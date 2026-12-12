import { TAXONOMY } from "../content/taxonomy";
import { audit } from "../audit";
import { all, countOf, get, placeholders, run, tx } from "../db";
import { PermissionError, ValidationError, isForeignKeyConstraint, isUniqueConstraint } from "../errors";
import { newId, nowIso, slugify, uniqueSlug } from "../slug";
import type { Actor } from "../types";

export type SystemRow = {
  id: string;
  name: string;
  slug: string;
  description: string;
  parent_id: string | null;
  sort_order: number;
  status: string;
};

function assertAdmin(actor: Actor) {
  if (actor.role !== "admin") throw new PermissionError();
}

export function seedTaxonomyIfEmpty() {
  const existing = countOf("SELECT COUNT(*) AS total FROM systems");
  if (existing > 0) return false;
  const stamp = nowIso();
  tx(() => {
    TAXONOMY.forEach((system, systemIndex) => {
      const id = `sys_${slugify(system.name)}`;
      run(
        `INSERT INTO systems (id, name, slug, description, parent_id, sort_order, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, NULL, ?, 'active', ?, ?)`,
        [id, system.name, slugify(system.name), system.description, systemIndex, stamp, stamp],
      );
      const parentSlug = slugify(system.name);
      system.shelves.forEach((shelf, shelfIndex) => {
        const shelfSlug = slugify(shelf);
        run(
          `INSERT INTO systems (id, name, slug, description, parent_id, sort_order, status, created_at, updated_at)
           VALUES (?, ?, ?, '', ?, ?, 'active', ?, ?)`,
          [`sys_${parentSlug}_${shelfSlug}`, shelf, `${parentSlug}-${shelfSlug}`, id, shelfIndex, stamp, stamp],
        );
      });
    });
  });
  return true;
}

export function listSystems(options?: { includeArchived?: boolean }) {
  const where = options?.includeArchived ? "" : "WHERE status = 'active'";
  return all<SystemRow>(`SELECT id, name, slug, description, parent_id, sort_order, status FROM systems ${where} ORDER BY sort_order, name COLLATE NOCASE`);
}

export function listTags() {
  return all<{ id: string; name: string; slug: string; description: string }>(
    "SELECT id, name, slug, description FROM tags ORDER BY name COLLATE NOCASE",
  );
}

export function systemTrail(systems: { id: string; name: string; parent_id: string | null }[], id: string) {
  const byId = new Map(systems.map((system) => [system.id, system]));
  const names: string[] = [];
  let current = byId.get(id);
  const seen = new Set<string>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    names.unshift(current.name);
    current = current.parent_id ? byId.get(current.parent_id) : undefined;
  }
  return names.join(" / ");
}

export function orderedSystems(systems: SystemRow[]) {
  const ordered: SystemRow[] = [];
  const children = new Map<string | null, SystemRow[]>();
  for (const system of systems) {
    const parent = system.parent_id && systems.some((item) => item.id === system.parent_id) ? system.parent_id : null;
    const list = children.get(parent) || [];
    list.push(system);
    children.set(parent, list);
  }
  const walk = (parentId: string | null) => {
    for (const system of children.get(parentId) || []) {
      ordered.push(system);
      walk(system.id);
    }
  };
  walk(null);
  return ordered;
}

export function systemTree(options?: { includeArchived?: boolean }) {
  const systems = listSystems(options);
  return orderedSystems(systems).map((system) => {
    const trail = systemTrail(systems, system.id);
    return { id: system.id, name: system.name, trail, depth: Math.max(0, nestingDepth(system.id, systems) - 1) };
  });
}

export function systemChoices(options?: { includeArchived?: boolean }) {
  return systemTree(options).map((system) => ({ id: system.id, name: system.trail, depth: system.depth }));
}

export function ancestorSystems(systemId: string) {
  const systems = listSystems({ includeArchived: true });
  const byId = new Map(systems.map((system) => [system.id, system]));
  const chain: SystemRow[] = [];
  let parentId = byId.get(systemId)?.parent_id ?? null;
  const seen = new Set<string>();
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = byId.get(parentId);
    if (!parent) break;
    chain.unshift(parent);
    parentId = parent.parent_id;
  }
  return chain;
}

export function systemFamilyIds(systemId: string) {
  const systems = listSystems({ includeArchived: true });
  return [systemId, ...childrenOfSystem(systemId, systems)];
}

export function systemTechniqueCount(systemId: string, publishedOnly: boolean) {
  const status = publishedOnly ? "t.status = 'published'" : "t.status != 'archived'";
  const ids = systemFamilyIds(systemId);
  const marks = placeholders(ids.length);
  return countOf(
    `SELECT COUNT(DISTINCT t.id) AS total FROM techniques t
     WHERE ${status} AND EXISTS (
       SELECT 1 FROM technique_systems ts WHERE ts.technique_id = t.id AND ts.system_id IN (${marks})
     )`,
    ids,
  );
}

function childrenOfSystem(id: string, systems: SystemRow[]): string[] {
  const direct = systems.filter((system) => system.parent_id === id).map((system) => system.id);
  return direct.flatMap((child) => [child, ...childrenOfSystem(child, systems)]);
}

function nestingDepth(id: string | null, systems: { id: string; parent_id: string | null }[]): number {
  let depth = 0;
  let current = id;
  const seen = new Set<string>();
  while (current && !seen.has(current)) {
    seen.add(current);
    depth += 1;
    current = systems.find((system) => system.id === current)?.parent_id ?? null;
    if (depth > 8) break;
  }
  return depth;
}

function subtreeHeight(id: string, systems: { id: string; parent_id: string | null }[]): number {
  const children = systems.filter((system) => system.parent_id === id);
  if (!children.length) return 1;
  return 1 + Math.max(...children.map((child) => subtreeHeight(child.id, systems)));
}

export function systemParentChoices(systemId: string) {
  const systems = listSystems({ includeArchived: true });
  const current = systems.find((system) => system.id === systemId);
  const blocked = new Set([systemId, ...childrenOfSystem(systemId, systems)]);
  const hanging = subtreeHeight(systemId, systems);
  return orderedSystems(systems)
    .filter((system) => {
      if (blocked.has(system.id)) return false;
      if (system.id === current?.parent_id) return true;
      return nestingDepth(system.id, systems) + hanging <= 6;
    })
    .map((system) => ({ id: system.id, name: systemTrail(systems, system.id) }));
}

export function createSystem(actor: Actor, input: { name: string; description?: string; parentId?: string | null }) {
  assertAdmin(actor);
  const name = input.name.trim();
  if (name.length < 2) throw new ValidationError("Give the system a name.", { name: "Give the system a name." });
  const systems = listSystems({ includeArchived: true });
  if (input.parentId && nestingDepth(input.parentId, systems) >= 6) {
    throw new ValidationError("That system is nested too deeply.");
  }
  const id = newId("sys");
  const stamp = nowIso();
  const sort = systems.length;
  try {
    tx(() => {
      const slug = uniqueSlug(name, (candidate) => Boolean(get("SELECT id FROM systems WHERE slug = ?", [candidate])));
      run(
        `INSERT INTO systems (id, name, slug, description, parent_id, sort_order, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [id, name, slug, input.description?.trim() || "", input.parentId || null, sort, stamp, stamp],
      );
      audit(actor.id, "system.create", "system", id, `Created system ${name}.`);
    });
  } catch (error) {
    if (isUniqueConstraint(error)) throw new ValidationError("A system with that name already exists.");
    throw error;
  }
  return id;
}

export function updateSystem(actor: Actor, id: string, input: { name: string; description: string; parentId: string | null }) {
  assertAdmin(actor);
  const existing = get<SystemRow>("SELECT id, name, slug, description, parent_id, sort_order, status FROM systems WHERE id = ?", [id]);
  if (!existing) throw new ValidationError("That system could not be found.");
  if (input.parentId === id) throw new ValidationError("A system cannot sit inside itself.");
  const systems = listSystems({ includeArchived: true });
  if (input.parentId && childrenOfSystem(id, systems).includes(input.parentId)) {
    throw new ValidationError("That move would create a loop.");
  }
  if (input.parentId && input.parentId !== existing.parent_id && nestingDepth(input.parentId, systems) + subtreeHeight(id, systems) > 6) {
    throw new ValidationError("That would nest this system too deeply.");
  }
  const name = input.name.trim();
  if (name.length < 2) throw new ValidationError("Give the system a name.", { name: "Give the system a name." });
  tx(() => {
    let slug = existing.slug;
    if (name !== existing.name) {
      slug = uniqueSlug(name, (candidate) => Boolean(get("SELECT id FROM systems WHERE slug = ? AND id != ?", [candidate, id])));
      if (slug !== existing.slug) {
        run(
          `INSERT INTO slug_redirects (entity_type, slug, entity_id, created_at) VALUES ('system', ?, ?, ?)
           ON CONFLICT(entity_type, slug) DO UPDATE SET entity_id = excluded.entity_id, created_at = excluded.created_at`,
          [existing.slug, id, nowIso()],
        );
        run("DELETE FROM slug_redirects WHERE entity_type = 'system' AND slug = ?", [slug]);
      }
    }
    run("UPDATE systems SET name = ?, slug = ?, description = ?, parent_id = ?, updated_at = ? WHERE id = ?", [
      name,
      slug,
      input.description.trim(),
      input.parentId,
      nowIso(),
      id,
    ]);
    audit(actor.id, "system.update", "system", id, `Updated system ${name}.`);
  });
}

export function archiveSystem(actor: Actor, id: string, archived: boolean) {
  assertAdmin(actor);
  const existing = get<{ name: string }>("SELECT name FROM systems WHERE id = ?", [id]);
  if (!existing) throw new ValidationError("That system could not be found.");
  run("UPDATE systems SET status = ?, updated_at = ? WHERE id = ?", [archived ? "archived" : "active", nowIso(), id]);
  audit(actor.id, archived ? "system.archive" : "system.restore", "system", id, `${archived ? "Archived" : "Restored"} ${existing.name}.`);
}

export function systemImpact(id: string) {
  return {
    techniques: countOf("SELECT COUNT(*) AS total FROM technique_systems WHERE system_id = ?", [id]),
    children: countOf("SELECT COUNT(*) AS total FROM systems WHERE parent_id = ?", [id]),
  };
}

export function deleteSystem(actor: Actor, id: string) {
  assertAdmin(actor);
  const impact = systemImpact(id);
  if (impact.techniques || impact.children) {
    throw new ValidationError(
      `This system still has ${impact.children} systems inside it and ${impact.techniques} technique links. Move or archive them first. Nothing was deleted.`,
    );
  }
  const existing = get<{ name: string }>("SELECT name FROM systems WHERE id = ?", [id]);
  if (!existing) throw new ValidationError("That system could not be found.");
  try {
    tx(() => {
      run("DELETE FROM systems WHERE id = ?", [id]);
      audit(actor.id, "system.delete", "system", id, `Deleted system ${existing.name}.`);
    });
  } catch (error) {
    if (isForeignKeyConstraint(error)) throw new ValidationError("That system is still in use. Nothing was deleted.");
    throw error;
  }
}

export function reorderSystems(actor: Actor, ids: string[]) {
  assertAdmin(actor);
  tx(() => {
    ids.forEach((id, index) => run("UPDATE systems SET sort_order = ? WHERE id = ?", [index, id]));
  });
}

export type SeriesTechnique = { id: string; name: string; slug: string; status: string; position: number | null; isPrimary: boolean };

/** Techniques filed directly in one system, in series order: numbered first, then the rest oldest first. */
export function seriesTechniques(systemId: string): SeriesTechnique[] {
  return all<{ id: string; name: string; slug: string; status: string; position: number | null; is_primary: number }>(
    `SELECT t.id, t.name, t.slug, t.status, ts.position, ts.is_primary
     FROM technique_systems ts JOIN techniques t ON t.id = ts.technique_id
     WHERE ts.system_id = ? AND t.status != 'archived'
     ORDER BY ts.position IS NULL, ts.position, t.created_at, t.name COLLATE NOCASE`,
    [systemId],
  ).map((row) => ({ id: row.id, name: row.name, slug: row.slug, status: row.status, position: row.position, isPrimary: row.is_primary === 1 }));
}

/** Numbers a system's techniques 1, 2, 3… in the order given. Techniques left out keep their number. */
export function setSeriesOrder(actor: Actor, systemId: string, techniqueIds: string[]) {
  assertAdmin(actor);
  const system = get<{ id: string; name: string }>("SELECT id, name FROM systems WHERE id = ?", [systemId]);
  if (!system) throw new ValidationError("That system could not be found.");
  const ids = [...new Set(techniqueIds.filter(Boolean))];
  tx(() => {
    ids.forEach((id, index) => {
      run("UPDATE technique_systems SET position = ? WHERE system_id = ? AND technique_id = ?", [index + 1, systemId, id]);
    });
    audit(actor.id, "system.order", "system", systemId, `Set the technique order in ${system.name}.`, { count: ids.length });
  });
}

export function createTag(actor: Actor, name: string, description = "") {
  if (actor.role === "viewer") throw new PermissionError();
  const clean = name.trim();
  if (clean.length < 2) throw new ValidationError("Give the tag a name.");
  const existing = get<{ id: string }>("SELECT id FROM tags WHERE name = ?", [clean]);
  if (existing) return existing.id;
  const id = newId("tag");
  const slug = uniqueSlug(clean, (candidate) => Boolean(get("SELECT id FROM tags WHERE slug = ?", [candidate])));
  try {
    run("INSERT INTO tags (id, name, slug, description) VALUES (?, ?, ?, ?)", [id, clean, slug, description.trim()]);
  } catch (error) {
    if (isUniqueConstraint(error)) {
      const again = get<{ id: string }>("SELECT id FROM tags WHERE name = ?", [clean]);
      if (again) return again.id;
    }
    throw error;
  }
  return id;
}

export function updateTag(actor: Actor, id: string, name: string, description: string) {
  assertAdmin(actor);
  const clean = name.trim();
  if (clean.length < 2) throw new ValidationError("Give the tag a name.");
  const slug = uniqueSlug(clean, (candidate) => Boolean(get("SELECT id FROM tags WHERE slug = ? AND id != ?", [candidate, id])));
  try {
    run("UPDATE tags SET name = ?, slug = ?, description = ? WHERE id = ?", [clean, slug, description.trim(), id]);
  } catch (error) {
    if (isUniqueConstraint(error)) throw new ValidationError("A tag with that name already exists.");
    throw error;
  }
  audit(actor.id, "tag.update", "tag", id, `Renamed a tag to ${clean}.`);
}

export function deleteTag(actor: Actor, id: string) {
  assertAdmin(actor);
  const used = countOf("SELECT COUNT(*) AS total FROM technique_tags WHERE tag_id = ?", [id]);
  const existing = get<{ name: string }>("SELECT name FROM tags WHERE id = ?", [id]);
  if (!existing) throw new ValidationError("That tag could not be found.");
  tx(() => {
    run("DELETE FROM tags WHERE id = ?", [id]);
    audit(actor.id, "tag.delete", "tag", id, `Deleted tag ${existing.name}.`, { unlinked: used });
  });
}

export function findSystemBySlug(slug: string) {
  const direct = get<SystemRow>("SELECT id, name, slug, description, parent_id, sort_order, status FROM systems WHERE slug = ?", [slug]);
  if (direct) return direct;
  const redirect = get<{ entity_id: string }>("SELECT entity_id FROM slug_redirects WHERE entity_type = 'system' AND slug = ?", [slug]);
  if (!redirect) return undefined;
  return get<SystemRow>("SELECT id, name, slug, description, parent_id, sort_order, status FROM systems WHERE id = ?", [redirect.entity_id]);
}
