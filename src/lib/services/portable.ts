import { audit } from "../audit";
import { all, get, getDb, run, tx } from "../db";
import { foldCategoriesIntoSystems } from "../fold-categories";
import { PermissionError, ValidationError } from "../errors";
import { reindexClass, reindexTechnique } from "../search-index";
import { nowIso } from "../slug";
import type { Actor } from "../types";

export function exportPortable() {
  return {
    formatVersion: 1,
    exportedAt: nowIso(),
    note: "This file is the journal records. Video and image files are not inside it. Back up the uploads folder as well. A storage key is a reference, not a copy of the footage.",
    settings: all("SELECT key, value, type FROM app_settings"),
    systems: all("SELECT * FROM systems"),
    tags: all("SELECT * FROM tags"),
    techniques: all("SELECT * FROM techniques"),
    techniqueSystems: all("SELECT * FROM technique_systems"),
    techniqueTags: all("SELECT * FROM technique_tags"),
    relations: all("SELECT * FROM technique_relations"),
    videos: all(
      `SELECT id, technique_id, title, description, video_type, storage_provider, storage_key, original_filename, mime_type,
              file_size, duration_seconds, width, height, sort_order, is_primary, upload_status, timestamp_notes,
              instructional_id, instructional_order, created_at
       FROM technique_videos`,
    ),
    instructionals: all("SELECT id, name, slug, instructor, notes, created_at, updated_at FROM instructionals"),
    images: all("SELECT * FROM technique_media"),
    classes: all("SELECT * FROM classes"),
    instructors: all("SELECT * FROM class_instructors"),
    classTechniques: all("SELECT * FROM class_techniques"),
  };
}

type Bundle = ReturnType<typeof exportPortable>;

const COLUMNS = {
  systems: ["id", "name", "slug", "description", "parent_id", "sort_order", "status", "created_at", "updated_at"],
  tags: ["id", "name", "slug", "description"],
  techniques: [
    "id", "name", "slug", "alternate_names", "summary", "explanation", "steps", "key_details", "common_mistakes",
    "technique_types", "gi_status", "difficulty", "status", "cover_media_id", "is_example", "created_by", "updated_by", "created_at", "updated_at",
  ],
  classes: [
    "id", "title", "class_date", "start_time", "end_time", "class_type", "status", "description", "objectives", "notes",
    "warmup_notes", "reflections", "archived", "is_example", "created_by", "updated_by", "created_at", "updated_at",
  ],
  classTechniques: ["id", "class_id", "technique_id", "sort_order", "class_specific_notes", "is_concept", "created_at"],
  relations: ["id", "source_technique_id", "target_technique_id", "relation_type", "notes"],
  instructionals: ["id", "name", "slug", "instructor", "notes", "created_at", "updated_at"],
} as const;

function asRows(value: unknown) {
  return Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
}

function cell(value: unknown) {
  if (typeof value === "string" || typeof value === "number" || value === null) return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  return null;
}

function insertNew(table: string, columns: readonly string[], row: Record<string, unknown>, id: string) {
  if (get(`SELECT 1 AS ok FROM ${table} WHERE id = ?`, [id])) return false;
  const values = columns.map((column) => cell(row[column]));
  try {
    run(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`, values);
    return true;
  } catch {
    return false;
  }
}

function stageLegacyCategories(categories: Record<string, unknown>[], links: Record<string, unknown>[]) {
  const db = getDb();
  const stamp = nowIso();
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      system_id TEXT NOT NULL,
      parent_id TEXT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS technique_categories (
      technique_id TEXT NOT NULL,
      category_id TEXT NOT NULL,
      is_primary INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (technique_id, category_id)
    );
  `);
  const insertCategory = db.prepare(
    `INSERT OR IGNORE INTO categories (id, system_id, parent_id, name, slug, description, sort_order, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const row of categories) {
    if (typeof row.id !== "string" || typeof row.name !== "string" || typeof row.system_id !== "string") continue;
    insertCategory.run(
      row.id,
      row.system_id,
      typeof row.parent_id === "string" ? row.parent_id : null,
      row.name,
      typeof row.slug === "string" ? row.slug : "shelf",
      typeof row.description === "string" ? row.description : "",
      Number(row.sort_order) || 0,
      row.status === "archived" ? "archived" : "active",
      typeof row.created_at === "string" ? row.created_at : stamp,
      typeof row.updated_at === "string" ? row.updated_at : stamp,
    );
  }
  const insertLink = db.prepare("INSERT OR IGNORE INTO technique_categories (technique_id, category_id, is_primary) VALUES (?, ?, ?)");
  for (const row of links) {
    if (typeof row.technique_id !== "string" || typeof row.category_id !== "string") continue;
    insertLink.run(row.technique_id, row.category_id, Number(row.is_primary) ? 1 : 0);
  }
}

export function importPortable(actor: Actor, raw: unknown) {
  if (actor.role !== "admin") throw new PermissionError();
  if (!raw || typeof raw !== "object") throw new ValidationError("That file is not a journal export.");
  const bundle = raw as Partial<Bundle>;
  if (bundle.formatVersion !== 1) throw new ValidationError("This export version is not supported. Expected formatVersion 1.");
  const report = { inserted: 0, skipped: 0 };
  const remember = (ok: boolean) => {
    if (ok) report.inserted += 1;
    else report.skipped += 1;
  };
  tx(() => {
    for (const row of asRows(bundle.systems)) remember(typeof row.id === "string" && insertNew("systems", COLUMNS.systems, row, row.id));
    for (const row of asRows(bundle.tags)) remember(typeof row.id === "string" && insertNew("tags", COLUMNS.tags, row, row.id));
    for (const row of asRows(bundle.techniques)) remember(typeof row.id === "string" && insertNew("techniques", COLUMNS.techniques, row, row.id));
    for (const row of asRows(bundle.classes)) remember(typeof row.id === "string" && insertNew("classes", COLUMNS.classes, row, row.id));
    for (const row of asRows(bundle.classTechniques)) {
      if (row.is_concept == null) row.is_concept = 0;
      remember(typeof row.id === "string" && insertNew("class_techniques", COLUMNS.classTechniques, row, row.id));
    }
    for (const row of asRows(bundle.relations)) remember(typeof row.id === "string" && insertNew("technique_relations", COLUMNS.relations, row, row.id));
    for (const row of asRows(bundle.instructionals)) {
      remember(typeof row.id === "string" && insertNew("instructionals", COLUMNS.instructionals, row, row.id));
    }
    for (const row of asRows(bundle.videos)) {
      if (typeof row.id !== "string" || !("instructional_id" in row)) continue;
      if (!get("SELECT 1 AS ok FROM technique_videos WHERE id = ?", [row.id])) {
        report.skipped += 1;
        continue;
      }
      let instructionalId = typeof row.instructional_id === "string" && row.instructional_id ? row.instructional_id : null;
      if (instructionalId && !get("SELECT 1 AS ok FROM instructionals WHERE id = ?", [instructionalId])) instructionalId = null;
      run("UPDATE technique_videos SET instructional_id = ?, instructional_order = ? WHERE id = ?", [
        instructionalId,
        Number(row.instructional_order) || 0,
        row.id,
      ]);
      report.inserted += 1;
    }
    for (const row of asRows(bundle.techniqueSystems)) {
      const techniqueId = String(row.technique_id || "");
      const systemId = String(row.system_id || "");
      if (!techniqueId || !systemId || get("SELECT 1 AS ok FROM technique_systems WHERE technique_id = ? AND system_id = ?", [techniqueId, systemId])) {
        report.skipped += 1;
        continue;
      }
      const position = Number(row.position);
      run("INSERT INTO technique_systems (technique_id, system_id, is_primary, position) VALUES (?, ?, ?, ?)", [
        techniqueId,
        systemId,
        Number(row.is_primary) ? 1 : 0,
        Number.isInteger(position) && position > 0 ? position : null,
      ]);
      report.inserted += 1;
    }
    const legacyCategories = asRows((bundle as { categories?: unknown }).categories);
    const legacyLinks = asRows((bundle as { techniqueCategories?: unknown }).techniqueCategories);
    if (legacyCategories.length) {
      stageLegacyCategories(legacyCategories, legacyLinks);
      foldCategoriesIntoSystems(getDb());
      report.inserted += legacyCategories.length;
    }
    for (const row of asRows(bundle.techniques)) {
      if (typeof row.id === "string") reindexTechnique(row.id);
    }
    for (const row of asRows(bundle.classes)) {
      if (typeof row.id === "string") reindexClass(row.id);
    }
    audit(actor.id, "data.import", "system", null, `Imported journal data. ${report.inserted} added, ${report.skipped} left untouched.`, report);
  });
  return report;
}
