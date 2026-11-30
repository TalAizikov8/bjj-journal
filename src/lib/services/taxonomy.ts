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

export type CategoryRow = {
  id: string;
  system_id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string;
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
      system.categories.forEach((category, categoryIndex) => {
        const categorySlug = slugify(category);
        run(
          `INSERT INTO categories (id, system_id, parent_id, name, slug, description, sort_order, status, created_at, updated_at)
           VALUES (?, ?, NULL, ?, ?, '', ?, 'active', ?, ?)`,
          [`cat_${slugify(system.name)}_${categorySlug}`, id, category, categorySlug, categoryIndex, stamp, stamp],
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

export function listCategories(options?: { includeArchived?: boolean }) {
  const where = options?.includeArchived ? "" : "WHERE status = 'active'";
  return all<CategoryRow>(
    `SELECT id, system_id, parent_id, name, slug, description, sort_order, status FROM categories ${where} ORDER BY sort_order, name COLLATE NOCASE`,
  );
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

export function systemChoices(options?: { includeArchived?: boolean }) {
  const systems = listSystems(options);
  return orderedSystems(systems).map((system) => ({
    id: system.id,
    name: systemTrail(systems, system.id),
  }));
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
     WHERE ${status} AND (
       EXISTS (SELECT 1 FROM technique_systems ts WHERE ts.technique_id = t.id AND ts.system_id IN (${marks}))
       OR EXISTS (
         SELECT 1 FROM technique_categories tc
         JOIN categories c ON c.id = tc.category_id
         WHERE tc.technique_id = t.id AND c.system_id IN (${marks})
       )
     )`,
    [...ids, ...ids],
  );
}

function childrenOfSystem(id: string, systems: SystemRow[]): string[] {
  const direct = systems.filter((system) => system.parent_id === id).map((system) => system.id);
  return direct.flatMap((child) => [child, ...childrenOfSystem(child, systems)]);
}

function categoryDepth(id: string | null, categories: CategoryRow[]): number {
  let depth = 0;
  let current = id;
  while (current) {
    depth += 1;
    current = categories.find((category) => category.id === current)?.parent_id ?? null;
    if (depth > 8) break;
  }
  return depth;
}

export function createSystem(actor: Actor, input: { name: string; description?: string; parentId?: string | null }) {
  assertAdmin(actor);
  const name = input.name.trim();
  if (name.length < 2) throw new ValidationError("Give the system a name.", { name: "Give the system a name." });
  const systems = listSystems({ includeArchived: true });
  if (input.parentId && categoryDepth(input.parentId, systems.map((system) => ({ ...system, system_id: "", parent_id: system.parent_id }))) >= 6) {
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
  if (input.parentId && categoryDepth(input.parentId, systems.map((system) => ({ ...system, system_id: "", parent_id: system.parent_id }))) >= 6) {
    throw new ValidationError("That system is nested too deeply.");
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
    categories: countOf("SELECT COUNT(*) AS total FROM categories WHERE system_id = ?", [id]),
    children: countOf("SELECT COUNT(*) AS total FROM systems WHERE parent_id = ?", [id]),
  };
}

export function deleteSystem(actor: Actor, id: string) {
  assertAdmin(actor);
  const impact = systemImpact(id);
  if (impact.techniques || impact.categories || impact.children) {
    throw new ValidationError(
      `This system still has ${impact.categories} categories, ${impact.children} nested systems and ${impact.techniques} technique links. Move or archive them first. Nothing was deleted.`,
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

export function createCategory(actor: Actor, input: { systemId: string; parentId?: string | null; name: string; description?: string }) {
  assertAdmin(actor);
  const name = input.name.trim();
  if (name.length < 2) throw new ValidationError("Give the category a name.", { name: "Give the category a name." });
  const system = get("SELECT id FROM systems WHERE id = ?", [input.systemId]);
  if (!system) throw new ValidationError("Choose a system for this category.");
  const categories = listCategories({ includeArchived: true });
  if (input.parentId && categoryDepth(input.parentId, categories) >= 6) throw new ValidationError("That category is nested too deeply.");
  const id = newId("cat");
  const stamp = nowIso();
  try {
    tx(() => {
      const slug = uniqueSlug(name, (candidate) =>
        Boolean(get("SELECT id FROM categories WHERE system_id = ? AND slug = ?", [input.systemId, candidate])),
      );
      const sort = countOf("SELECT COUNT(*) AS total FROM categories WHERE system_id = ?", [input.systemId]);
      run(
        `INSERT INTO categories (id, system_id, parent_id, name, slug, description, sort_order, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [id, input.systemId, input.parentId || null, name, slug, input.description?.trim() || "", sort, stamp, stamp],
      );
      audit(actor.id, "category.create", "category", id, `Created category ${name}.`);
    });
  } catch (error) {
    if (isUniqueConstraint(error)) throw new ValidationError("That category name is already used in this system.");
    throw error;
  }
  return id;
}

export function updateCategory(
  actor: Actor,
  id: string,
  input: { name: string; description: string; systemId: string; parentId: string | null },
) {
  assertAdmin(actor);
  const existing = get<CategoryRow>("SELECT id, system_id, parent_id, name, slug, description, sort_order, status FROM categories WHERE id = ?", [id]);
  if (!existing) throw new ValidationError("That category could not be found.");
  if (input.parentId === id) throw new ValidationError("A category cannot sit inside itself.");
  const categories = listCategories({ includeArchived: true });
  if (input.parentId) {
    let current: string | null = input.parentId;
    while (current) {
      if (current === id) throw new ValidationError("That move would create a loop.");
      const parent: CategoryRow | undefined = categories.find((category) => category.id === current);
      current = parent?.parent_id ?? null;
    }
    if (categoryDepth(input.parentId, categories) >= 6) throw new ValidationError("That category is nested too deeply.");
  }
  const name = input.name.trim();
  tx(() => {
    const slug = uniqueSlug(name, (candidate) =>
      Boolean(get("SELECT id FROM categories WHERE system_id = ? AND slug = ? AND id != ?", [input.systemId, candidate, id])),
    );
    run(
      `UPDATE categories SET name = ?, slug = ?, description = ?, system_id = ?, parent_id = ?, updated_at = ? WHERE id = ?`,
      [name, slug, input.description.trim(), input.systemId, input.parentId, nowIso(), id],
    );
    audit(actor.id, "category.update", "category", id, `Updated category ${name}.`);
  });
}

export function categoryImpact(id: string) {
  return {
    techniques: countOf("SELECT COUNT(*) AS total FROM technique_categories WHERE category_id = ?", [id]),
    children: countOf("SELECT COUNT(*) AS total FROM categories WHERE parent_id = ?", [id]),
  };
}

export function archiveCategory(actor: Actor, id: string, archived: boolean) {
  assertAdmin(actor);
  const existing = get<{ name: string }>("SELECT name FROM categories WHERE id = ?", [id]);
  if (!existing) throw new ValidationError("That category could not be found.");
  run("UPDATE categories SET status = ?, updated_at = ? WHERE id = ?", [archived ? "archived" : "active", nowIso(), id]);
  audit(actor.id, archived ? "category.archive" : "category.restore", "category", id, `${archived ? "Archived" : "Restored"} ${existing.name}.`);
}

export function deleteCategory(actor: Actor, id: string) {
  assertAdmin(actor);
  const impact = categoryImpact(id);
  if (impact.techniques || impact.children) {
    throw new ValidationError(
      `This category is linked to ${impact.techniques} techniques and has ${impact.children} subcategories. Move them or archive the category. Nothing was deleted.`,
    );
  }
  const existing = get<{ name: string }>("SELECT name FROM categories WHERE id = ?", [id]);
  if (!existing) throw new ValidationError("That category could not be found.");
  tx(() => {
    run("DELETE FROM categories WHERE id = ?", [id]);
    audit(actor.id, "category.delete", "category", id, `Deleted category ${existing.name}.`);
  });
}

export function reorderCategories(actor: Actor, ids: string[]) {
  assertAdmin(actor);
  tx(() => {
    ids.forEach((id, index) => run("UPDATE categories SET sort_order = ? WHERE id = ?", [index, id]));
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
