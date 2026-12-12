import { PAGE_SIZE } from "../constants";
import { all, countOf, get, placeholders, run } from "../db";
import { PermissionError, ValidationError } from "../errors";
import { toFtsQuery } from "../search-index";
import { nowIso } from "../slug";
import type { Actor, SortKey } from "../types";
import { listSystems, systemTrail } from "./taxonomy";

export type CatalogueFilters = {
  q?: string;
  systemIds?: string[];
  homeOnly?: boolean;
  /**
   * Series order: systems in tree order (the shelf itself first). When set, techniques sort by the
   * earliest of these systems they are filed in, then by their position there, then oldest first.
   */
  orderSystemIds?: string[];
  gi?: string[];
  types?: string[];
  difficulties?: string[];
  tagIds?: string[];
  statuses?: string[];
  taughtFrom?: string;
  taughtTo?: string;
  classType?: string;
  sort?: SortKey;
  page?: number;
  pageSize?: number;
};

export type TechniqueCard = {
  id: string;
  name: string;
  slug: string;
  summary: string;
  giStatus: string;
  difficulty: string;
  status: string;
  isExample: boolean;
  types: string[];
  systemName: string | null;
  taughtCount: number;
  lastTaught: string | null;
  coverMediaId: string | null;
  /** Position inside the first orderSystemIds system, when the listing asked for series order. */
  position: number | null;
};

function writer(actor: Actor | null) {
  return Boolean(actor && actor.role !== "viewer");
}

function expandIds(ids: string[], rows: { id: string; parent_id: string | null }[]) {
  const selected = new Set(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const row of rows) {
      if (row.parent_id && selected.has(row.parent_id) && !selected.has(row.id)) {
        selected.add(row.id);
        grew = true;
      }
    }
  }
  return [...selected];
}

function giValues(selected: string[]) {
  const values = new Set<string>();
  if (selected.includes("gi")) {
    values.add("gi");
    values.add("both");
  }
  if (selected.includes("nogi")) {
    values.add("nogi");
    values.add("both");
  }
  if (selected.includes("both")) values.add("both");
  return [...values];
}

function likeTerm(value: string) {
  return `%${value.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

export function searchTechniques(actor: Actor | null, filters: CatalogueFilters) {
  const where: string[] = [];
  const params: Array<string | number | null> = [];
  const canDraft = writer(actor);
  let statuses = (filters.statuses ?? []).filter((status) => ["draft", "published", "archived"].includes(status));
  if (!canDraft) statuses = ["published"];
  else if (!statuses.length) statuses = ["draft", "published"];
  where.push(`t.status IN (${placeholders(statuses.length)})`);
  params.push(...statuses);

  const query = filters.q?.trim() ?? "";
  if (query) {
    const fts = toFtsQuery(query);
    const like = likeTerm(query);
    if (fts) {
      where.push(`(
        t.id IN (SELECT technique_id FROM technique_search WHERE technique_search MATCH ?)
        OR t.name LIKE ? ESCAPE '\\'
        OR t.alternate_names LIKE ? ESCAPE '\\'
      )`);
      params.push(fts, like, like);
    } else {
      where.push("(t.name LIKE ? ESCAPE '\\' OR t.alternate_names LIKE ? ESCAPE '\\')");
      params.push(like, like);
    }
  }

  if (filters.systemIds?.length) {
    const systems = filters.homeOnly ? filters.systemIds : expandIds(filters.systemIds, listSystems({ includeArchived: true }));
    where.push(
      `EXISTS (SELECT 1 FROM technique_systems ts WHERE ts.technique_id = t.id AND ts.system_id IN (${placeholders(systems.length)})${filters.homeOnly ? " AND ts.is_primary = 1" : ""})`,
    );
    params.push(...systems);
  }

  if (filters.gi?.length) {
    const values = giValues(filters.gi);
    if (values.length) {
      where.push(`t.gi_status IN (${placeholders(values.length)})`);
      params.push(...values);
    }
  }

  if (filters.types?.length) {
    where.push(
      `EXISTS (SELECT 1 FROM json_each(t.technique_types) je WHERE je.value IN (${placeholders(filters.types.length)}))`,
    );
    params.push(...filters.types);
  }

  if (filters.difficulties?.length) {
    where.push(`t.difficulty IN (${placeholders(filters.difficulties.length)})`);
    params.push(...filters.difficulties);
  }

  if (filters.tagIds?.length) {
    where.push(
      `EXISTS (SELECT 1 FROM technique_tags tt WHERE tt.technique_id = t.id AND tt.tag_id IN (${placeholders(filters.tagIds.length)}))`,
    );
    params.push(...filters.tagIds);
  }

  if (filters.taughtFrom || filters.taughtTo) {
    where.push(`EXISTS (
      SELECT 1 FROM class_techniques ct
      JOIN classes c ON c.id = ct.class_id
      WHERE ct.technique_id = t.id AND ct.is_concept = 0 AND c.archived = 0
        AND (? = '' OR c.class_date >= ?)
        AND (? = '' OR c.class_date <= ?)
    )`);
    params.push(filters.taughtFrom || "", filters.taughtFrom || "", filters.taughtTo || "", filters.taughtTo || "");
  }

  if (filters.classType) {
    where.push(`EXISTS (
      SELECT 1 FROM class_techniques ct
      JOIN classes c ON c.id = ct.class_id
      WHERE ct.technique_id = t.id AND ct.is_concept = 0 AND c.archived = 0 AND c.class_type = ?
    )`);
    params.push(filters.classType);
  }

  const sort = filters.sort || "recent";
  const order =
    sort === "alpha"
      ? "t.name COLLATE NOCASE ASC"
      : sort === "updated"
        ? "t.updated_at DESC"
        : sort === "taught"
          ? "taught.last_taught IS NULL, taught.last_taught DESC"
          : sort === "oldest_taught"
            ? "taught.first_taught IS NULL, taught.first_taught ASC"
            : sort === "frequent"
              ? "COALESCE(taught.taught_count, 0) DESC, t.name COLLATE NOCASE ASC"
              : "t.created_at DESC";

  const orderIds = filters.orderSystemIds?.filter(Boolean) ?? [];
  const orderParams: Array<string | number | null> = [];
  let orderSql = order;
  let positionSql = "NULL";
  if (orderIds.length) {
    const rank = orderIds.map(() => "WHEN ? THEN ?").join(" ");
    orderSql = `(SELECT MIN((CASE ts.system_id ${rank} END) * 100000 + COALESCE(ts.position, 99999))
        FROM technique_systems ts WHERE ts.technique_id = t.id AND ts.system_id IN (${placeholders(orderIds.length)})) IS NULL,
      (SELECT MIN((CASE ts.system_id ${rank} END) * 100000 + COALESCE(ts.position, 99999))
        FROM technique_systems ts WHERE ts.technique_id = t.id AND ts.system_id IN (${placeholders(orderIds.length)})),
      t.created_at ASC, t.name COLLATE NOCASE ASC`;
    const rankParams = orderIds.flatMap((id, index) => [id, index]);
    orderParams.push(...rankParams, ...orderIds, ...rankParams, ...orderIds);
    positionSql = "(SELECT ts.position FROM technique_systems ts WHERE ts.technique_id = t.id AND ts.system_id = ?)";
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const from = `
    FROM techniques t
    LEFT JOIN (
      SELECT ct.technique_id, COUNT(*) AS taught_count, MAX(c.class_date) AS last_taught, MIN(c.class_date) AS first_taught
      FROM class_techniques ct
      JOIN classes c ON c.id = ct.class_id AND c.archived = 0
      WHERE ct.is_concept = 0
      GROUP BY ct.technique_id
    ) taught ON taught.technique_id = t.id
    ${whereSql}
  `;
  const total = countOf(`SELECT COUNT(*) AS total ${from}`, params);
  const pageSize = Math.min(60, Math.max(1, filters.pageSize || PAGE_SIZE));
  const page = Math.max(1, filters.page || 1);
  const rows = all<{
    id: string;
    name: string;
    slug: string;
    summary: string;
    gi_status: string;
    difficulty: string;
    status: string;
    is_example: number;
    technique_types: string;
    cover_media_id: string | null;
    taught_count: number | null;
    last_taught: string | null;
    system_id: string | null;
    series_position: number | null;
  }>(
    `SELECT t.id, t.name, t.slug, t.summary, t.gi_status, t.difficulty, t.status, t.is_example, t.technique_types, t.cover_media_id,
            COALESCE(taught.taught_count, 0) AS taught_count, taught.last_taught,
            (SELECT s.id FROM technique_systems ts JOIN systems s ON s.id = ts.system_id WHERE ts.technique_id = t.id AND ts.is_primary = 1 LIMIT 1) AS system_id,
            ${positionSql} AS series_position
     ${from}
     ORDER BY ${orderSql}
     LIMIT ? OFFSET ?`,
    [...(orderIds.length ? [orderIds[0]] : []), ...params, ...orderParams, pageSize, (page - 1) * pageSize],
  );

  const systems = listSystems({ includeArchived: true });
  const items: TechniqueCard[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    summary: row.summary,
    giStatus: row.gi_status,
    difficulty: row.difficulty,
    status: row.status,
    isExample: row.is_example === 1,
    types: JSON.parse(row.technique_types || "[]") as string[],
    systemName: row.system_id ? systemTrail(systems, row.system_id) : null,
    taughtCount: Number(row.taught_count || 0),
    lastTaught: row.last_taught,
    coverMediaId: row.cover_media_id,
    position: row.series_position ?? null,
  }));
  return { total, page, pageSize, items };
}

export function techniqueSequence(actor: Actor | null, techniqueId: string, filters: CatalogueFilters) {
  const items: { id: string; name: string; slug: string }[] = [];
  const first = searchTechniques(actor, { ...filters, page: 1, pageSize: 60 });
  items.push(...first.items);
  const pages = Math.ceil(first.total / first.pageSize);
  for (let page = 2; page <= pages; page += 1) {
    items.push(...searchTechniques(actor, { ...filters, page, pageSize: 60 }).items);
  }
  const index = items.findIndex((item) => item.id === techniqueId);
  if (index < 0) return null;
  return {
    index,
    total: items.length,
    previous: index > 0 ? { name: items[index - 1].name, slug: items[index - 1].slug } : null,
    next: index < items.length - 1 ? { name: items[index + 1].name, slug: items[index + 1].slug } : null,
  };
}

export function searchClasses(
  actor: Actor | null,
  filters: {
    q?: string;
    from?: string;
    to?: string;
    classType?: string;
    status?: string;
    instructorId?: string;
    systemId?: string;
    techniqueId?: string;
    includeArchived?: boolean;
    page?: number;
    pageSize?: number;
  },
) {
  const where: string[] = [];
  const params: Array<string | number | null> = [];
  const showArchived = Boolean(filters.includeArchived && writer(actor));
  if (!showArchived) where.push("c.archived = 0");
  if (filters.from) {
    where.push("c.class_date >= ?");
    params.push(filters.from);
  }
  if (filters.to) {
    where.push("c.class_date <= ?");
    params.push(filters.to);
  }
  if (filters.classType) {
    where.push("c.class_type = ?");
    params.push(filters.classType);
  }
  if (filters.status) {
    where.push("c.status = ?");
    params.push(filters.status);
  }
  if (filters.instructorId) {
    where.push("EXISTS (SELECT 1 FROM class_instructors ci WHERE ci.class_id = c.id AND ci.user_id = ?)");
    params.push(filters.instructorId);
  }
  if (filters.techniqueId) {
    where.push("EXISTS (SELECT 1 FROM class_techniques ct WHERE ct.class_id = c.id AND ct.technique_id = ?)");
    params.push(filters.techniqueId);
  }
  if (filters.systemId) {
    where.push(`EXISTS (
      SELECT 1 FROM class_techniques ct
      JOIN technique_systems ts ON ts.technique_id = ct.technique_id
      WHERE ct.class_id = c.id AND ts.system_id = ?
    )`);
    params.push(filters.systemId);
  }
  const query = filters.q?.trim() ?? "";
  if (query) {
    const fts = toFtsQuery(query);
    const like = likeTerm(query);
    if (fts) {
      where.push(`(c.id IN (SELECT class_id FROM class_search WHERE class_search MATCH ?) OR c.title LIKE ? ESCAPE '\\')`);
      params.push(fts, like);
    } else {
      where.push("c.title LIKE ? ESCAPE '\\'");
      params.push(like);
    }
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = countOf(`SELECT COUNT(*) AS total FROM classes c ${whereSql}`, params);
  const pageSize = Math.min(120, Math.max(1, filters.pageSize || PAGE_SIZE));
  const page = Math.max(1, filters.page || 1);
  const rows = all<{
    id: string;
    title: string;
    class_date: string;
    start_time: string | null;
    end_time: string | null;
    class_type: string;
    status: string;
    description: string;
    archived: number;
    is_example: number;
    technique_count: number;
    instructor_label: string | null;
  }>(
    `SELECT c.id, c.title, c.class_date, c.start_time, c.end_time, c.class_type, c.status, c.description, c.archived, c.is_example,
            (SELECT COUNT(*) FROM class_techniques ct WHERE ct.class_id = c.id) AS technique_count,
            (SELECT GROUP_CONCAT(ci.label, ', ') FROM class_instructors ci WHERE ci.class_id = c.id) AS instructor_label
     FROM classes c
     ${whereSql}
     ORDER BY c.class_date DESC, c.start_time DESC, c.title COLLATE NOCASE
     LIMIT ? OFFSET ?`,
    [...params, pageSize, (page - 1) * pageSize],
  );
  return {
    total,
    page,
    pageSize,
    items: rows.map((row) => ({
      id: row.id,
      title: row.title,
      classDate: row.class_date,
      startTime: row.start_time,
      endTime: row.end_time,
      classType: row.class_type,
      status: row.status,
      description: row.description,
      archived: row.archived === 1,
      isExample: row.is_example === 1,
      techniqueCount: Number(row.technique_count || 0),
      instructors: row.instructor_label || "",
    })),
  };
}

export function globalSearch(actor: Actor | null, q: string) {
  const query = q.trim();
  if (query.length < 2) return { techniques: [], classes: [] };
  return {
    techniques: searchTechniques(actor, { q: query, page: 1, pageSize: 6, sort: "alpha" }).items,
    classes: searchClasses(actor, { q: query, page: 1, pageSize: 5 }).items,
  };
}

export function techniqueIdsInClass(classId: string) {
  return all<{ technique_id: string }>("SELECT technique_id FROM class_techniques WHERE class_id = ?", [classId]).map((row) => row.technique_id);
}

export function savedViews(userId: string, entity: string) {
  return all<{ id: string; name: string; query: string }>(
    "SELECT id, name, query FROM saved_views WHERE user_id = ? AND entity = ? ORDER BY name COLLATE NOCASE",
    [userId, entity],
  );
}

export function saveView(actor: Actor, name: string, entity: string, query: string) {
  if (actor.role === "viewer") throw new PermissionError();
  const clean = name.trim();
  if (clean.length < 2) throw new ValidationError("Give the saved view a name.");
  const id = `view_${crypto.randomUUID()}`;
  run("INSERT INTO saved_views (id, user_id, name, entity, query, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
    id,
    actor.id,
    clean.slice(0, 80),
    entity,
    query,
    nowIso(),
  ]);
  return id;
}

export function deleteView(actor: Actor, id: string) {
  const row = get<{ user_id: string }>("SELECT user_id FROM saved_views WHERE id = ?", [id]);
  if (!row) return;
  if (row.user_id !== actor.id && actor.role !== "admin") throw new PermissionError();
  run("DELETE FROM saved_views WHERE id = ?", [id]);
}
