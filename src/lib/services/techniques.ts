import { audit } from "../audit";
import { relationMeta } from "../constants";
import { all, countOf, get, placeholders, run, tx } from "../db";
import { NotFoundError, PermissionError, ValidationError } from "../errors";
import { parseJson } from "../json";
import { reindexClass, reindexClassesForTechnique, reindexTechnique } from "../search-index";
import { queueDeletion } from "../storage";
import { assertKnownDifficulty, getSettings, knownTechniqueTypes, labelFor } from "../settings";
import { newId, nowIso, slugify, uniqueSlug } from "../slug";
import { createTag, listSystems, systemTrail } from "./taxonomy";
import type { TechniqueInput } from "../validators";
import type { Actor, GiStatus, Step, TechniqueStatus } from "../types";

export type TechniqueRecord = {
  id: string;
  name: string;
  slug: string;
  alternateNames: string[];
  summary: string;
  explanation: string;
  steps: Step[];
  keyDetails: string[];
  commonMistakes: string[];
  techniqueTypes: string[];
  giStatus: GiStatus;
  difficulty: string;
  status: TechniqueStatus;
  coverMediaId: string | null;
  isExample: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
};

type TechniqueRow = {
  id: string;
  name: string;
  slug: string;
  alternate_names: string;
  summary: string;
  explanation: string;
  steps: string;
  key_details: string;
  common_mistakes: string;
  technique_types: string;
  gi_status: GiStatus;
  difficulty: string;
  status: TechniqueStatus;
  cover_media_id: string | null;
  is_example: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
};

function assertWrite(actor: Actor) {
  if (actor.role === "viewer") throw new PermissionError();
}

function assertAdmin(actor: Actor) {
  if (actor.role !== "admin") throw new PermissionError();
}

export function mapTechnique(row: TechniqueRow): TechniqueRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    alternateNames: parseJson<string[]>(row.alternate_names, []),
    summary: row.summary,
    explanation: row.explanation,
    steps: parseJson<Step[]>(row.steps, []),
    keyDetails: parseJson<string[]>(row.key_details, []),
    commonMistakes: parseJson<string[]>(row.common_mistakes, []),
    techniqueTypes: parseJson<string[]>(row.technique_types, []),
    giStatus: row.gi_status,
    difficulty: row.difficulty,
    status: row.status,
    coverMediaId: row.cover_media_id,
    isExample: row.is_example === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
  };
}

const TECHNIQUE_COLUMNS = `id, name, slug, alternate_names, summary, explanation, steps, key_details, common_mistakes,
  technique_types, gi_status, difficulty, status, cover_media_id, is_example, created_at, updated_at, created_by, updated_by`;

export function getTechniqueRow(id: string) {
  const row = get<TechniqueRow>(`SELECT ${TECHNIQUE_COLUMNS} FROM techniques WHERE id = ?`, [id]);
  return row ? mapTechnique(row) : undefined;
}

export function resolveTechniqueSlug(slug: string) {
  const direct = get<TechniqueRow>(`SELECT ${TECHNIQUE_COLUMNS} FROM techniques WHERE slug = ?`, [slug]);
  if (direct) return { technique: mapTechnique(direct), redirectedFrom: null as string | null };
  const redirect = get<{ entity_id: string }>("SELECT entity_id FROM slug_redirects WHERE entity_type = 'technique' AND slug = ?", [slug]);
  if (!redirect) return null;
  const current = get<TechniqueRow>(`SELECT ${TECHNIQUE_COLUMNS} FROM techniques WHERE id = ?`, [redirect.entity_id]);
  if (!current) return null;
  return { technique: mapTechnique(current), redirectedFrom: slug };
}

function canSee(actor: Actor | null, technique: TechniqueRecord) {
  if (technique.status !== "draft") return true;
  return Boolean(actor && actor.role !== "viewer");
}

export function requireVisibleTechnique(actor: Actor | null, slug: string) {
  const resolved = resolveTechniqueSlug(slug);
  if (!resolved || !canSee(actor, resolved.technique)) throw new NotFoundError("That technique is not available.");
  return resolved;
}

function normalizeLinks(input: TechniqueInput) {
  const systemIds = [...new Set(input.systemIds)];
  if (systemIds.length) {
    const found = countOf(`SELECT COUNT(*) AS total FROM systems WHERE id IN (${placeholders(systemIds.length)})`, systemIds);
    if (found !== systemIds.length) throw new ValidationError("One of the systems no longer exists. Reload and choose again.");
  }
  const primarySystemId = input.primarySystemId && systemIds.includes(input.primarySystemId) ? input.primarySystemId : systemIds[0] ?? null;
  return { systemIds, primarySystemId };
}

function replaceLinks(techniqueId: string, input: TechniqueInput) {
  const links = normalizeLinks(input);
  const saved = new Map(
    all<{ system_id: string; position: number | null }>("SELECT system_id, position FROM technique_systems WHERE technique_id = ?", [
      techniqueId,
    ]).map((row) => [row.system_id, row.position]),
  );
  const requested = input.systemPositions ?? {};
  run("DELETE FROM technique_systems WHERE technique_id = ?", [techniqueId]);
  for (const systemId of links.systemIds) {
    const position = Object.prototype.hasOwnProperty.call(requested, systemId) ? requested[systemId] ?? null : saved.get(systemId) ?? null;
    run("INSERT INTO technique_systems (technique_id, system_id, is_primary, position) VALUES (?, ?, ?, ?)", [
      techniqueId,
      systemId,
      systemId === links.primarySystemId ? 1 : 0,
      position,
    ]);
  }
}

function replaceTags(actor: Actor, techniqueId: string, names: string[]) {
  run("DELETE FROM technique_tags WHERE technique_id = ?", [techniqueId]);
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  for (const name of unique) {
    const tagId = createTag(actor, name);
    run("INSERT OR IGNORE INTO technique_tags (technique_id, tag_id) VALUES (?, ?)", [techniqueId, tagId]);
  }
}

function replaceRelations(techniqueId: string, relations: TechniqueInput["relations"]) {
  // Links are stored on both sides (A -> B and B -> A). The edit form only lists the outgoing rows, so a link the
  // user removed there must also lose its reverse row, otherwise the public page would still show it.
  const previousOutgoing = new Set(
    all<{ target_technique_id: string }>("SELECT target_technique_id FROM technique_relations WHERE source_technique_id = ?", [techniqueId]).map(
      (row) => row.target_technique_id,
    ),
  );
  const kept = new Set(relations.map((relation) => relation.targetId));
  for (const targetId of previousOutgoing) {
    if (!kept.has(targetId)) {
      run("DELETE FROM technique_relations WHERE source_technique_id = ? AND target_technique_id = ?", [targetId, techniqueId]);
    }
  }
  run("DELETE FROM technique_relations WHERE source_technique_id = ?", [techniqueId]);
  const seen = new Set<string>();
  for (const relation of relations) {
    if (relation.targetId === techniqueId) throw new ValidationError("A technique cannot be related to itself.");
    const key = `${relation.targetId}:${relation.type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const target = get("SELECT id FROM techniques WHERE id = ?", [relation.targetId]);
    if (!target) throw new ValidationError("One of the related techniques no longer exists.");
    run(
      `INSERT INTO technique_relations (id, source_technique_id, target_technique_id, relation_type, notes)
       VALUES (?, ?, ?, ?, ?)`,
      [newId("rel"), techniqueId, relation.targetId, relation.type, relation.notes?.trim() || ""],
    );
  }
}

function assertDuplicate(name: string, ignoreId: string | null, confirm: boolean | undefined) {
  const existing = get<{ id: string; slug: string; name: string }>(
    "SELECT id, slug, name FROM techniques WHERE name = ? COLLATE NOCASE AND id != ?",
    [name, ignoreId ?? ""],
  );
  if (existing && !confirm) {
    if (existing.id === ignoreId) return;
    const error = new ValidationError(`A technique named "${existing.name}" already exists. Open that record, or confirm that this is a separate variation.`, {
      name: "A technique with this name already exists.",
    }, "duplicate_name");
    throw error;
  }
}

function cleanSteps(steps: TechniqueInput["steps"]): Step[] {
  return steps.map((step) => ({ id: step.id || newId("step"), text: step.text.trim() }));
}

function writeColumns(input: TechniqueInput) {
  if (!assertKnownDifficulty(input.difficulty)) throw new ValidationError("Choose a difficulty from the list.", { difficulty: "Choose a difficulty." });
  if (!knownTechniqueTypes(input.techniqueTypes)) throw new ValidationError("One of the technique types is no longer available.");
  return {
    alternateNames: [...new Set(input.alternateNames.map((name) => name.trim()).filter(Boolean))],
    steps: cleanSteps(input.steps),
    keyDetails: input.keyDetails.map((item) => item.trim()).filter(Boolean),
    commonMistakes: input.commonMistakes.map((item) => item.trim()).filter(Boolean),
  };
}

export function createTechnique(actor: Actor, input: TechniqueInput, options?: { example?: boolean; id?: string }) {
  assertWrite(actor);
  const clean = writeColumns(input);
  return tx(() => {
    assertDuplicate(input.name, null, input.confirmDuplicate);
    const id = options?.id || newId("tech");
    const slug = uniqueSlug(input.slug || input.name, (candidate) => Boolean(get("SELECT id FROM techniques WHERE slug = ?", [candidate])));
    const stamp = nowIso();
    run(
      `INSERT INTO techniques (
        id, name, slug, alternate_names, summary, explanation, steps, key_details, common_mistakes, technique_types,
        gi_status, difficulty, status, cover_media_id, is_example, created_by, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)`,
      [
        id,
        input.name.trim(),
        slug,
        JSON.stringify(clean.alternateNames),
        input.summary.trim(),
        input.explanation.trim(),
        JSON.stringify(clean.steps),
        JSON.stringify(clean.keyDetails),
        JSON.stringify(clean.commonMistakes),
        JSON.stringify(input.techniqueTypes),
        input.giStatus,
        input.difficulty,
        input.status,
        options?.example ? 1 : 0,
        actor.id,
        actor.id,
        stamp,
        stamp,
      ],
    );
    replaceLinks(id, input);
    replaceTags(actor, id, input.tagNames);
    replaceRelations(id, input.relations);
    reindexTechnique(id);
    audit(actor.id, "technique.create", "technique", id, `Created technique ${input.name.trim()}.`);
    return { id, slug };
  });
}

export function updateTechnique(actor: Actor, id: string, input: TechniqueInput) {
  assertWrite(actor);
  const existing = getTechniqueRow(id);
  if (!existing) throw new NotFoundError();
  const clean = writeColumns(input);
  return tx(() => {
    assertDuplicate(input.name, id, input.confirmDuplicate);
    let slug = existing.slug;
    const requested = input.slug?.trim() ? slugify(input.slug) : existing.slug;
    if (requested !== existing.slug) {
      if (get("SELECT id FROM techniques WHERE slug = ? AND id != ?", [requested, id])) {
        throw new ValidationError("That web address is already used.", { slug: "That web address is already used." });
      }
      run(
        `INSERT INTO slug_redirects (entity_type, slug, entity_id, created_at) VALUES ('technique', ?, ?, ?)
         ON CONFLICT(entity_type, slug) DO UPDATE SET entity_id = excluded.entity_id, created_at = excluded.created_at`,
        [existing.slug, id, nowIso()],
      );
      run("DELETE FROM slug_redirects WHERE entity_type = 'technique' AND slug = ?", [requested]);
      slug = requested;
    }
    run(
      `UPDATE techniques SET
        name = ?, slug = ?, alternate_names = ?, summary = ?, explanation = ?, steps = ?, key_details = ?, common_mistakes = ?,
        technique_types = ?, gi_status = ?, difficulty = ?, status = ?, updated_by = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.name.trim(),
        slug,
        JSON.stringify(clean.alternateNames),
        input.summary.trim(),
        input.explanation.trim(),
        JSON.stringify(clean.steps),
        JSON.stringify(clean.keyDetails),
        JSON.stringify(clean.commonMistakes),
        JSON.stringify(input.techniqueTypes),
        input.giStatus,
        input.difficulty,
        input.status,
        actor.id,
        nowIso(),
        id,
      ],
    );
    replaceLinks(id, input);
    replaceTags(actor, id, input.tagNames);
    replaceRelations(id, input.relations);
    reindexTechnique(id);
    reindexClassesForTechnique(id);
    audit(actor.id, "technique.update", "technique", id, `Updated technique ${input.name.trim()}.`);
    return { id, slug };
  });
}

export function setTechniqueStatus(actor: Actor, id: string, status: TechniqueStatus) {
  assertWrite(actor);
  const existing = getTechniqueRow(id);
  if (!existing) throw new NotFoundError();
  tx(() => {
    run("UPDATE techniques SET status = ?, updated_by = ?, updated_at = ? WHERE id = ?", [status, actor.id, nowIso(), id]);
    audit(actor.id, "technique.status", "technique", id, `Marked ${existing.name} as ${status}.`);
  });
}

export function techniqueDeletePreview(id: string) {
  const technique = getTechniqueRow(id);
  if (!technique) throw new NotFoundError();
  const classes = all<{ id: string; title: string; class_date: string }>(
    `SELECT c.id, c.title, c.class_date FROM classes c
     JOIN class_techniques ct ON ct.class_id = c.id
     WHERE ct.technique_id = ?
     ORDER BY c.class_date DESC`,
    [id],
  );
  const relations = countOf(
    "SELECT COUNT(*) AS total FROM technique_relations WHERE source_technique_id = ? OR target_technique_id = ?",
    [id, id],
  );
  return { technique, classes, relations };
}

export function permanentlyDeleteTechnique(actor: Actor, id: string) {
  assertAdmin(actor);
  const preview = techniqueDeletePreview(id);
  const files = [
    ...all<{ storage_provider: string; storage_key: string }>("SELECT storage_provider, storage_key FROM technique_videos WHERE technique_id = ?", [id]),
    ...all<{ storage_provider: string; storage_key: string }>("SELECT storage_provider, storage_key FROM technique_media WHERE technique_id = ?", [id]),
  ];
  tx(() => {
    run("DELETE FROM technique_search WHERE technique_id = ?", [id]);
    run("DELETE FROM slug_redirects WHERE entity_type = 'technique' AND (entity_id = ? OR slug = ?)", [id, preview.technique.slug]);
    run("DELETE FROM techniques WHERE id = ?", [id]);
    audit(actor.id, "technique.delete", "technique", id, `Permanently deleted ${preview.technique.name}.`, {
      classes: preview.classes.length,
    });
  });
  for (const row of preview.classes) reindexClass(row.id);
  for (const file of files) queueDeletion(file.storage_provider, file.storage_key, actor.id);
}

export function techniqueTaxonomy(id: string) {
  const linked = all<{ id: string; name: string; slug: string; is_primary: number; position: number | null }>(
    `SELECT s.id, s.name, s.slug, ts.is_primary, ts.position FROM technique_systems ts
     JOIN systems s ON s.id = ts.system_id WHERE ts.technique_id = ? ORDER BY ts.is_primary DESC, s.name`,
    [id],
  );
  const allSystems = listSystems({ includeArchived: true });
  const systems = linked.map((system) => ({ ...system, trail: systemTrail(allSystems, system.id) }));
  const tags = all<{ id: string; name: string; slug: string }>(
    `SELECT g.id, g.name, g.slug FROM technique_tags tt JOIN tags g ON g.id = tt.tag_id
     WHERE tt.technique_id = ? ORDER BY g.name`,
    [id],
  );
  return { systems, tags };
}

export function techniqueRelations(id: string) {
  const rows = all<{
    id: string;
    source_technique_id: string;
    target_technique_id: string;
    relation_type: string;
    notes: string;
    other_id: string;
    other_name: string;
    other_slug: string;
    other_status: string;
  }>(
    `SELECT r.id, r.source_technique_id, r.target_technique_id, r.relation_type, r.notes,
            t.id AS other_id, t.name AS other_name, t.slug AS other_slug, t.status AS other_status
     FROM technique_relations r
     JOIN techniques t ON t.id = CASE WHEN r.source_technique_id = ? THEN r.target_technique_id ELSE r.source_technique_id END
     WHERE r.source_technique_id = ? OR r.target_technique_id = ?
     ORDER BY t.name COLLATE NOCASE`,
    [id, id, id],
  );
  const mapped = rows.map((row) => {
    const outgoing = row.source_technique_id === id;
    const meta = relationMeta(row.relation_type);
    return {
      id: row.id,
      type: row.relation_type,
      notes: row.notes,
      outgoing,
      label: outgoing ? meta.outgoing : meta.incoming,
      technique: { id: row.other_id, name: row.other_name, slug: row.other_slug, status: row.other_status },
    };
  });
  return dedupeRelations(mapped);
}

type RelationView = {
  id: string;
  type: string;
  notes: string;
  outgoing: boolean;
  label: string;
  technique: { id: string; name: string; slug: string; status: string };
};

/**
 * One entry per related technique. A link saved on both sides (A -> B and B -> A) is one relationship, so it is
 * listed once. The entry kept is, in order: an outgoing row (the edit form lists outgoing rows only), then a row
 * with a specific relation type over the generic "related", then the first row. Notes are kept from whichever row has them.
 */
function dedupeRelations(items: RelationView[]) {
  const score = (item: RelationView) => (item.outgoing ? 2 : 0) + (item.type !== "related" ? 1 : 0);
  const chosen = new Map<string, RelationView>();
  for (const item of items) {
    const current = chosen.get(item.technique.id);
    if (!current) {
      chosen.set(item.technique.id, item);
      continue;
    }
    const winner = score(item) > score(current) ? item : current;
    const loser = winner === item ? current : item;
    chosen.set(item.technique.id, winner.notes ? winner : { ...winner, notes: loser.notes });
  }
  return [...chosen.values()];
}

export function teachingHistory(id: string, actor: Actor | null) {
  const archived = actor && actor.role !== "viewer" ? "" : "AND c.archived = 0";
  return all<{ id: string; title: string; class_date: string; class_type: string; status: string; notes: string; archived: number; concept: number }>(
    `SELECT c.id, c.title, c.class_date, c.class_type, c.status, ct.class_specific_notes AS notes, c.archived, ct.is_concept AS concept
     FROM class_techniques ct
     JOIN classes c ON c.id = ct.class_id
     WHERE ct.technique_id = ? ${archived}
     ORDER BY c.class_date DESC, c.created_at DESC`,
    [id],
  );
}

export function techniqueChoices(actor: Actor | null) {
  const where = !actor || actor.role === "viewer" ? "status = 'published'" : "status != 'archived'";
  return all<{ id: string; name: string }>(`SELECT id, name FROM techniques WHERE ${where} ORDER BY name COLLATE NOCASE`).map((row) => ({
    id: row.id,
    name: row.name,
  }));
}

export function techniqueCount(publishedOnly: boolean) {
  return countOf(`SELECT COUNT(*) AS total FROM techniques WHERE ${publishedOnly ? "status = 'published'" : "status != 'archived'"}`);
}

export function difficultyLabel(value: string) {
  return labelFor(getSettings().difficulties, value);
}

export function typeLabels(values: string[]) {
  const settings = getSettings();
  return values.map((value) => labelFor(settings.techniqueTypes, value));
}
