type SqlValue = string | number | bigint | null | Uint8Array;

type Statement = {
  all(...params: SqlValue[]): unknown[];
  get(...params: SqlValue[]): unknown;
  run(...params: SqlValue[]): unknown;
};

export type FoldDb = {
  prepare(sql: string): Statement;
  exec(sql: string): void;
};

type Category = {
  id: string;
  system_id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string;
  sort_order: number;
  status: string;
  created_at: string;
  updated_at: string;
};

// Turns each category into a system inside its parent, then moves technique links across.
// Existing journals keep Closed guard, Submissions, and the rest as nested systems.
export function foldCategoriesIntoSystems(db: FoldDb) {
  const table = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'categories'").get() as { name: string } | undefined;
  if (!table) return;

  const categories = db
    .prepare(
      `SELECT id, system_id, parent_id, name, slug, description, sort_order, status, created_at, updated_at
       FROM categories`,
    )
    .all() as Category[];
  const byId = new Map(categories.map((row) => [row.id, row]));
  const depthOf = (row: Category) => {
    let depth = 0;
    let current = row.parent_id;
    const seen = new Set<string>();
    while (current && byId.has(current) && !seen.has(current)) {
      seen.add(current);
      depth += 1;
      current = byId.get(current)?.parent_id ?? null;
    }
    return depth;
  };
  categories.sort((a, b) => depthOf(a) - depthOf(b) || a.sort_order - b.sort_order);

  const taken = new Set((db.prepare("SELECT slug FROM systems").all() as { slug: string }[]).map((row) => row.slug));
  const idMap = new Map<string, string>();
  const insert = db.prepare(
    `INSERT INTO systems (id, name, slug, description, parent_id, sort_order, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const systemById = db.prepare("SELECT id, slug FROM systems WHERE id = ?");

  for (const category of categories) {
    const preferred = category.id.startsWith("cat_") ? `sys_${category.id.slice(4)}` : `sys_${category.id}`;
    const already = systemById.get(preferred) as { id: string; slug: string } | undefined;
    if (already) {
      idMap.set(category.id, already.id);
      continue;
    }
    const parentSystemId = category.parent_id ? idMap.get(category.parent_id) || null : category.system_id;
    const parent = parentSystemId ? (systemById.get(parentSystemId) as { id: string; slug: string } | undefined) : undefined;
    if (!parent) continue;
    const base = `${parent.slug}-${category.slug}`.replace(/-+$/g, "").slice(0, 80) || "shelf";
    let slug = base;
    let n = 2;
    while (taken.has(slug)) {
      const suffix = `-${n}`;
      slug = `${base.slice(0, 80 - suffix.length)}${suffix}`;
      n += 1;
    }
    taken.add(slug);
    insert.run(
      preferred,
      category.name,
      slug,
      category.description || "",
      parent.id,
      category.sort_order,
      category.status === "archived" ? "archived" : "active",
      category.created_at,
      category.updated_at,
    );
    idMap.set(category.id, preferred);
  }

  const links = db.prepare("SELECT technique_id, category_id, is_primary FROM technique_categories").all() as {
    technique_id: string;
    category_id: string;
    is_primary: number;
  }[];
  const techniqueExists = db.prepare("SELECT 1 AS ok FROM techniques WHERE id = ?");
  const findLink = db.prepare("SELECT 1 AS ok FROM technique_systems WHERE technique_id = ? AND system_id = ?");
  const addLink = db.prepare("INSERT INTO technique_systems (technique_id, system_id, is_primary) VALUES (?, ?, 0)");
  const clearPrimary = db.prepare("UPDATE technique_systems SET is_primary = 0 WHERE technique_id = ?");
  const setPrimary = db.prepare("UPDATE technique_systems SET is_primary = 1 WHERE technique_id = ? AND system_id = ?");

  for (const link of links) {
    const systemId = idMap.get(link.category_id);
    if (!systemId || !techniqueExists.get(link.technique_id)) continue;
    if (!findLink.get(link.technique_id, systemId)) addLink.run(link.technique_id, systemId);
    if (Number(link.is_primary)) {
      clearPrimary.run(link.technique_id);
      setPrimary.run(link.technique_id, systemId);
    }
  }

  const systems = db.prepare("SELECT id, parent_id FROM systems").all() as { id: string; parent_id: string | null }[];
  const parentOf = new Map(systems.map((row) => [row.id, row.parent_id]));
  const isAncestor = (ancestor: string, id: string) => {
    let current = parentOf.get(id) ?? null;
    const seen = new Set<string>();
    while (current && !seen.has(current)) {
      if (current === ancestor) return true;
      seen.add(current);
      current = parentOf.get(current) ?? null;
    }
    return false;
  };
  const techLinks = db.prepare("SELECT technique_id, system_id, is_primary FROM technique_systems").all() as {
    technique_id: string;
    system_id: string;
    is_primary: number;
  }[];
  const grouped = new Map<string, typeof techLinks>();
  for (const link of techLinks) {
    const list = grouped.get(link.technique_id) || [];
    list.push(link);
    grouped.set(link.technique_id, list);
  }
  const removeLink = db.prepare("DELETE FROM technique_systems WHERE technique_id = ? AND system_id = ?");
  for (const [techniqueId, list] of grouped) {
    const primary = list.find((link) => Number(link.is_primary));
    if (primary) {
      const descendants = list.filter((link) => link.system_id !== primary.system_id && isAncestor(primary.system_id, link.system_id));
      if (descendants.length === 1) {
        clearPrimary.run(techniqueId);
        setPrimary.run(techniqueId, descendants[0].system_id);
        removeLink.run(techniqueId, primary.system_id);
        primary.is_primary = 0;
      }
    }
    for (const link of list) {
      if (Number(link.is_primary)) continue;
      if (list.some((other) => other.system_id !== link.system_id && isAncestor(link.system_id, other.system_id))) {
        removeLink.run(techniqueId, link.system_id);
      }
    }
  }

  db.exec("DROP TABLE IF EXISTS technique_categories");
  db.exec("DROP TABLE IF EXISTS categories");
}
