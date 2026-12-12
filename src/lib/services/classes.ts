import { audit } from "../audit";
import { all, countOf, get, placeholders, run, tx } from "../db";
import { NotFoundError, PermissionError, ValidationError } from "../errors";
import { parseJson } from "../json";
import { reindexClass } from "../search-index";
import { assertKnownClassType, getSettings, labelFor } from "../settings";
import { isIsoDate } from "../format";
import { newId, nowIso } from "../slug";
import { listSystems, systemFamilyIds, systemTrail } from "./taxonomy";
import type { ClassInput } from "../validators";
import type { Actor, ClassStatus, TimestampNote } from "../types";

export type ClassRecord = {
  id: string;
  title: string;
  classDate: string;
  startTime: string | null;
  endTime: string | null;
  classType: string;
  status: ClassStatus;
  description: string;
  objectives: string;
  notes: string;
  warmupNotes: string;
  reflections: string;
  archived: boolean;
  isExample: boolean;
  createdAt: string;
  updatedAt: string;
};

type ClassRow = {
  id: string;
  title: string;
  class_date: string;
  start_time: string | null;
  end_time: string | null;
  class_type: string;
  status: ClassStatus;
  description: string;
  objectives: string;
  notes: string;
  warmup_notes: string;
  reflections: string;
  archived: number;
  is_example: number;
  created_at: string;
  updated_at: string;
};

function assertWrite(actor: Actor) {
  if (actor.role === "viewer") throw new PermissionError();
}

export function mapClass(row: ClassRow): ClassRecord {
  return {
    id: row.id,
    title: row.title,
    classDate: row.class_date,
    startTime: row.start_time,
    endTime: row.end_time,
    classType: row.class_type,
    status: row.status,
    description: row.description,
    objectives: row.objectives,
    notes: row.notes,
    warmupNotes: row.warmup_notes,
    reflections: row.reflections,
    archived: row.archived === 1,
    isExample: row.is_example === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const CLASS_COLUMNS = `id, title, class_date, start_time, end_time, class_type, status, description, objectives, notes,
  warmup_notes, reflections, archived, is_example, created_at, updated_at`;

function validateClass(input: ClassInput) {
  if (!isIsoDate(input.classDate)) throw new ValidationError("Choose a real calendar date.", { classDate: "Choose a real calendar date." });
  if (!assertKnownClassType(input.classType)) throw new ValidationError("Choose a class type from the list.", { classType: "Choose a class type." });
  const start = input.startTime || null;
  const end = input.endTime || null;
  if (start && end && end < start) throw new ValidationError("The end time is before the start time.", { endTime: "End time is before the start." });
  const techniqueIds = input.techniques.map((item) => item.techniqueId);
  if (new Set(techniqueIds).size !== techniqueIds.length) {
    throw new ValidationError("A technique can only appear once in a class.");
  }
  if (techniqueIds.length) {
    const found = countOf(`SELECT COUNT(*) AS total FROM techniques WHERE id IN (${placeholders(techniqueIds.length)})`, techniqueIds);
    if (found !== techniqueIds.length) throw new ValidationError("One of the selected techniques no longer exists. Open the picker again.");
  }
  return { start, end };
}

function replaceInstructors(classId: string, instructors: ClassInput["instructors"]) {
  run("DELETE FROM class_instructors WHERE class_id = ?", [classId]);
  const seen = new Set<string>();
  for (const instructor of instructors) {
    const label = instructor.label.trim();
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    if (instructor.userId && !get("SELECT id FROM users WHERE id = ?", [instructor.userId])) {
      throw new ValidationError("One of the instructors no longer has an account.");
    }
    run("INSERT INTO class_instructors (id, class_id, user_id, label) VALUES (?, ?, ?, ?)", [
      newId("ins"),
      classId,
      instructor.userId,
      label,
    ]);
  }
}

function replaceTechniques(classId: string, techniques: ClassInput["techniques"]) {
  run("DELETE FROM class_techniques WHERE class_id = ?", [classId]);
  techniques.forEach((technique, index) => {
    run(
      `INSERT INTO class_techniques (id, class_id, technique_id, sort_order, class_specific_notes, is_concept, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId("ct"), classId, technique.techniqueId, index, technique.notes.trim(), technique.concept ? 1 : 0, nowIso()],
    );
  });
}

export function createClass(actor: Actor, input: ClassInput, options?: { example?: boolean; id?: string }) {
  assertWrite(actor);
  const times = validateClass(input);
  return tx(() => {
    const id = options?.id || newId("cls");
    const stamp = nowIso();
    run(
      `INSERT INTO classes (
        id, title, class_date, start_time, end_time, class_type, status, description, objectives, notes,
        warmup_notes, reflections, archived, is_example, created_by, updated_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
      [
        id,
        input.title.trim(),
        input.classDate,
        times.start,
        times.end,
        input.classType,
        input.status,
        input.description.trim(),
        input.objectives.trim(),
        input.notes.trim(),
        input.warmupNotes.trim(),
        input.reflections.trim(),
        options?.example ? 1 : 0,
        actor.id,
        actor.id,
        stamp,
        stamp,
      ],
    );
    replaceInstructors(id, input.instructors);
    replaceTechniques(id, input.techniques);
    reindexClass(id);
    audit(actor.id, "class.create", "class", id, `Created class ${input.title.trim()} on ${input.classDate}.`, {
      techniques: input.techniques.length,
    });
    return id;
  });
}

export function updateClass(actor: Actor, id: string, input: ClassInput) {
  assertWrite(actor);
  const existing = getClass(id);
  if (!existing) throw new NotFoundError();
  const times = validateClass(input);
  tx(() => {
    run(
      `UPDATE classes SET title = ?, class_date = ?, start_time = ?, end_time = ?, class_type = ?, status = ?,
        description = ?, objectives = ?, notes = ?, warmup_notes = ?, reflections = ?, updated_by = ?, updated_at = ?
       WHERE id = ?`,
      [
        input.title.trim(),
        input.classDate,
        times.start,
        times.end,
        input.classType,
        input.status,
        input.description.trim(),
        input.objectives.trim(),
        input.notes.trim(),
        input.warmupNotes.trim(),
        input.reflections.trim(),
        actor.id,
        nowIso(),
        id,
      ],
    );
    replaceInstructors(id, input.instructors);
    replaceTechniques(id, input.techniques);
    reindexClass(id);
    audit(actor.id, "class.update", "class", id, `Updated class ${input.title.trim()}.`);
  });
}

export function getClass(id: string) {
  const row = get<ClassRow>(`SELECT ${CLASS_COLUMNS} FROM classes WHERE id = ?`, [id]);
  return row ? mapClass(row) : undefined;
}

export function classInstructors(id: string) {
  return all<{ id: string; user_id: string | null; label: string }>(
    "SELECT id, user_id, label FROM class_instructors WHERE class_id = ? ORDER BY label COLLATE NOCASE",
    [id],
  );
}

export type ClassTechniquePick = {
  techniqueId: string;
  name: string;
  summary: string;
  systemName: string | null;
  notes: string;
  concept: boolean;
};

export function techniquesForSystemClass(actor: Actor, systemId: string): ClassTechniquePick[] {
  assertWrite(actor);
  const systems = listSystems({ includeArchived: true });
  if (!systems.some((system) => system.id === systemId)) throw new ValidationError("Choose a system.");
  const ids = systemFamilyIds(systemId);
  const rank = new Map(ids.map((id, index) => [id, index]));
  const rows = all<{ id: string; name: string; summary: string; system_id: string; position: number | null; created_at: string }>(
    `SELECT t.id, t.name, t.summary, ts.system_id, ts.position, t.created_at
     FROM techniques t
     JOIN technique_systems ts ON ts.technique_id = t.id AND ts.is_primary = 1
     WHERE t.status != 'archived' AND ts.system_id IN (${placeholders(ids.length)})`,
    ids,
  );
  return rows
    .map((row) => ({
      techniqueId: row.id,
      name: row.name,
      summary: row.summary,
      systemName: systemTrail(systems, row.system_id),
      notes: "",
      rank: rank.get(row.system_id) ?? 0,
      position: row.position ?? Number.MAX_SAFE_INTEGER,
      createdAt: row.created_at,
    }))
    .sort(
      (left, right) =>
        left.rank - right.rank ||
        left.position - right.position ||
        left.createdAt.localeCompare(right.createdAt) ||
        left.name.localeCompare(right.name),
    )
    .map((item) => ({
      techniqueId: item.techniqueId,
      name: item.name,
      summary: item.summary,
      systemName: item.systemName,
      notes: item.notes,
      concept: false,
    }));
}

export function techniquesFromClass(actor: Actor, classId: string) {
  assertWrite(actor);
  const existing = getClass(classId);
  if (!existing || existing.archived) throw new NotFoundError("That class is not available to copy.");
  const techniques = classTechniques(classId, actor)
    .filter((technique) => !technique.hidden)
    .map((technique) => ({
      techniqueId: technique.techniqueId,
      name: technique.name,
      summary: technique.summary,
      systemName: technique.systemName,
      notes: technique.notes,
      concept: technique.concept,
    }));
  return {
    title: existing.title,
    description: existing.description,
    objectives: existing.objectives,
    warmupNotes: existing.warmupNotes,
    notes: existing.notes,
    techniques,
  };
}

export function recentClassChoices(exceptId = "") {
  return all<{ id: string; title: string; class_date: string }>(
    `SELECT id, title, class_date FROM classes
     WHERE archived = 0 AND (? = '' OR id != ?)
     ORDER BY class_date DESC, title COLLATE NOCASE
     LIMIT 60`,
    [exceptId, exceptId],
  );
}

export function classTechniques(id: string, actor: Actor | null) {
  const rows = all<{
    link_id: string;
    sort_order: number;
    notes: string;
    is_concept: number;
    technique_id: string;
    name: string;
    slug: string;
    summary: string;
    status: string;
    gi_status: string;
    system_id: string | null;
  }>(
    `SELECT ct.id AS link_id, ct.sort_order, ct.class_specific_notes AS notes, ct.is_concept,
            t.id AS technique_id, t.name, t.slug, t.summary, t.status, t.gi_status,
            s.id AS system_id
     FROM class_techniques ct
     JOIN techniques t ON t.id = ct.technique_id
     LEFT JOIN technique_systems ts ON ts.technique_id = t.id AND ts.is_primary = 1
     LEFT JOIN systems s ON s.id = ts.system_id
     WHERE ct.class_id = ?
     ORDER BY ct.sort_order ASC, t.name COLLATE NOCASE`,
    [id],
  );
  const hideDrafts = !actor || actor.role === "viewer";
  const systems = listSystems({ includeArchived: true });
  const visibleIds = rows.filter((row) => !(hideDrafts && row.status !== "published")).map((row) => row.technique_id);
  const clips = new Map<string, { id: string; title: string; notes: TimestampNote[] }[]>();
  if (visibleIds.length) {
    const videos = all<{ technique_id: string; id: string; title: string; timestamp_notes: string }>(
      `SELECT technique_id, id, title, timestamp_notes
       FROM technique_videos
       WHERE upload_status = 'ready' AND technique_id IN (${placeholders(visibleIds.length)})
       ORDER BY is_primary DESC, sort_order ASC, created_at ASC`,
      visibleIds,
    );
    for (const video of videos) {
      const list = clips.get(video.technique_id) ?? [];
      list.push({ id: video.id, title: video.title, notes: parseJson<TimestampNote[]>(video.timestamp_notes, []) });
      clips.set(video.technique_id, list);
    }
  }
  return rows.map((row) => {
    const hidden = hideDrafts && row.status !== "published";
    return {
      linkId: row.link_id,
      sortOrder: row.sort_order,
      notes: row.notes,
      concept: row.is_concept === 1,
      techniqueId: row.technique_id,
      name: hidden ? "Unpublished technique" : row.name,
      slug: hidden ? null : row.slug,
      summary: hidden ? "Instructors can see this draft. It is hidden from viewers." : row.summary,
      status: row.status,
      giStatus: row.gi_status,
      systemName: hidden || !row.system_id ? null : systemTrail(systems, row.system_id),
      hidden,
      videos: hidden ? [] : clips.get(row.technique_id) ?? [],
    };
  });
}

export function addTechniquesToClass(actor: Actor, classId: string, techniqueIds: string[], notes = "") {
  assertWrite(actor);
  if (!getClass(classId)) throw new NotFoundError();
  const unique = [...new Set(techniqueIds)];
  return tx(() => {
    const existing = new Set(
      all<{ technique_id: string }>("SELECT technique_id FROM class_techniques WHERE class_id = ?", [classId]).map((row) => row.technique_id),
    );
    const currentMax = get<{ max_order: number | null }>("SELECT MAX(sort_order) AS max_order FROM class_techniques WHERE class_id = ?", [classId]);
    let order = (currentMax?.max_order ?? -1) + 1;
    const added: string[] = [];
    const skipped: string[] = [];
    for (const techniqueId of unique) {
      if (existing.has(techniqueId)) {
        skipped.push(techniqueId);
        continue;
      }
      if (!get("SELECT id FROM techniques WHERE id = ?", [techniqueId])) {
        throw new ValidationError("One of the selected techniques no longer exists.");
      }
      run(
        `INSERT INTO class_techniques (id, class_id, technique_id, sort_order, class_specific_notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [newId("ct"), classId, techniqueId, order, notes, nowIso()],
      );
      order += 1;
      added.push(techniqueId);
    }
    if (added.length) {
      run("UPDATE classes SET updated_by = ?, updated_at = ? WHERE id = ?", [actor.id, nowIso(), classId]);
      reindexClass(classId);
      audit(actor.id, "class.techniques_add", "class", classId, `Added ${added.length} technique${added.length === 1 ? "" : "s"} to a class.`, {
        added,
      });
    }
    return { added, skipped };
  });
}

export function removeTechniqueFromClass(actor: Actor, classId: string, techniqueId: string) {
  assertWrite(actor);
  const link = get("SELECT id FROM class_techniques WHERE class_id = ? AND technique_id = ?", [classId, techniqueId]);
  if (!link) throw new NotFoundError("That technique is not on this class.");
  tx(() => {
    run("DELETE FROM class_techniques WHERE class_id = ? AND technique_id = ?", [classId, techniqueId]);
    run("UPDATE classes SET updated_by = ?, updated_at = ? WHERE id = ?", [actor.id, nowIso(), classId]);
    reindexClass(classId);
    audit(actor.id, "class.technique_remove", "class", classId, "Removed a technique from a class. The technique itself was kept.", {
      techniqueId,
    });
  });
}

export function reorderClassTechniques(actor: Actor, classId: string, orderedIds: string[]) {
  assertWrite(actor);
  tx(() => {
    const current = all<{ technique_id: string }>("SELECT technique_id FROM class_techniques WHERE class_id = ? ORDER BY sort_order", [classId]).map(
      (row) => row.technique_id,
    );
    const same = current.length === orderedIds.length && current.every((id) => orderedIds.includes(id));
    if (!same) throw new ValidationError("The technique list changed. Reload the class and try the order again.");
    orderedIds.forEach((techniqueId, index) => {
      run("UPDATE class_techniques SET sort_order = ? WHERE class_id = ? AND technique_id = ?", [index, classId, techniqueId]);
    });
    run("UPDATE classes SET updated_by = ?, updated_at = ? WHERE id = ?", [actor.id, nowIso(), classId]);
    audit(actor.id, "class.reorder", "class", classId, "Saved the teaching order.");
  });
}

export function updateClassTechniqueNotes(actor: Actor, classId: string, techniqueId: string, notes: string) {
  assertWrite(actor);
  const updated = run("UPDATE class_techniques SET class_specific_notes = ? WHERE class_id = ? AND technique_id = ?", [
    notes.trim(),
    classId,
    techniqueId,
  ]);
  if (!updated.changes) throw new NotFoundError("That technique is not on this class.");
}

export function duplicateClass(actor: Actor, id: string) {
  assertWrite(actor);
  const existing = getClass(id);
  if (!existing) throw new NotFoundError();
  const instructors = classInstructors(id).map((instructor) => ({ userId: instructor.user_id, label: instructor.label }));
  const techniques = all<{ technique_id: string; class_specific_notes: string; is_concept: number }>(
    "SELECT technique_id, class_specific_notes, is_concept FROM class_techniques WHERE class_id = ? ORDER BY sort_order",
    [id],
  ).map((row) => ({ techniqueId: row.technique_id, notes: row.class_specific_notes, concept: row.is_concept === 1 }));
  const copyId = createClass(actor, {
    title: `${existing.title} (copy)`.slice(0, 160),
    classDate: existing.classDate,
    startTime: existing.startTime,
    endTime: existing.endTime,
    classType: existing.classType,
    status: "planned",
    description: existing.description,
    objectives: existing.objectives,
    notes: existing.notes,
    warmupNotes: existing.warmupNotes,
    reflections: "",
    instructors,
    techniques,
  });
  audit(actor.id, "class.duplicate", "class", copyId, `Duplicated ${existing.title}.`, { sourceId: id });
  return copyId;
}

export function archiveClass(actor: Actor, id: string, archived: boolean) {
  assertWrite(actor);
  const existing = getClass(id);
  if (!existing) throw new NotFoundError();
  tx(() => {
    run("UPDATE classes SET archived = ?, updated_by = ?, updated_at = ? WHERE id = ?", [archived ? 1 : 0, actor.id, nowIso(), id]);
    audit(actor.id, archived ? "class.archive" : "class.restore", "class", id, `${archived ? "Archived" : "Restored"} ${existing.title}.`);
  });
}

export function deleteClass(actor: Actor, id: string) {
  if (actor.role !== "admin") throw new PermissionError("Only an administrator can permanently delete a class. Archive it if you want to hide it.");
  const existing = getClass(id);
  if (!existing) throw new NotFoundError();
  const techniqueCount = countOf("SELECT COUNT(*) AS total FROM class_techniques WHERE class_id = ?", [id]);
  tx(() => {
    run("DELETE FROM class_search WHERE class_id = ?", [id]);
    run("DELETE FROM classes WHERE id = ?", [id]);
    audit(actor.id, "class.delete", "class", id, `Deleted class ${existing.title}. Its techniques were kept.`, { techniqueCount });
  });
}

export function neighborClasses(id: string, classDate: string) {
  const previous = get<{ id: string; title: string; class_date: string }>(
    `SELECT id, title, class_date FROM classes
     WHERE archived = 0 AND (class_date < ? OR (class_date = ? AND id < ?))
     ORDER BY class_date DESC, id DESC LIMIT 1`,
    [classDate, classDate, id],
  );
  const next = get<{ id: string; title: string; class_date: string }>(
    `SELECT id, title, class_date FROM classes
     WHERE archived = 0 AND (class_date > ? OR (class_date = ? AND id > ?))
     ORDER BY class_date ASC, id ASC LIMIT 1`,
    [classDate, classDate, id],
  );
  return { previous, next };
}

export function relatedClasses(id: string) {
  return all<{ id: string; title: string; class_date: string; shared: number }>(
    `SELECT c.id, c.title, c.class_date, COUNT(*) AS shared
     FROM classes c
     JOIN class_techniques ct ON ct.class_id = c.id
     WHERE c.archived = 0 AND c.id != ?
       AND ct.technique_id IN (SELECT technique_id FROM class_techniques WHERE class_id = ?)
     GROUP BY c.id
     ORDER BY shared DESC, c.class_date DESC
     LIMIT 5`,
    [id, id],
  );
}

export function classTypeLabel(value: string) {
  return labelFor(getSettings().classTypes, value);
}

export function techniqueNamesByClass(classIds: string[]) {
  const map = new Map<string, string[]>();
  if (!classIds.length) return map;
  const rows = all<{ class_id: string; name: string }>(
    `SELECT ct.class_id, t.name
     FROM class_techniques ct
     JOIN techniques t ON t.id = ct.technique_id
     WHERE ct.class_id IN (${placeholders(classIds.length)})
     ORDER BY ct.sort_order`,
    classIds,
  );
  for (const row of rows) {
    const names = map.get(row.class_id) ?? [];
    names.push(row.name);
    map.set(row.class_id, names);
  }
  return map;
}

export function classesOnDates(from: string, to: string, includeArchived: boolean) {
  return all<ClassRow>(
    `SELECT ${CLASS_COLUMNS} FROM classes
     WHERE class_date >= ? AND class_date <= ? AND (? = 1 OR archived = 0)
     ORDER BY class_date ASC, start_time ASC, title COLLATE NOCASE`,
    [from, to, includeArchived ? 1 : 0],
  ).map(mapClass);
}
