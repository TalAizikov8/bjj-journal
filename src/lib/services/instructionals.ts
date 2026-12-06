import { audit } from "../audit";
import { all, get, run, tx } from "../db";
import { NotFoundError, PermissionError, ValidationError } from "../errors";
import { parseJson } from "../json";
import { newId, nowIso, uniqueSlug } from "../slug";
import type { Actor, TimestampNote } from "../types";

function assertWrite(actor: Actor) {
  if (actor.role === "viewer") throw new PermissionError();
}

export type InstructionalSummary = {
  id: string;
  name: string;
  slug: string;
  instructor: string;
  notes: string;
  videoCount: number;
};

export type InstructionalVideo = {
  id: string;
  title: string;
  description: string;
  notes: TimestampNote[];
  order: number;
  techniqueId: string;
  techniqueName: string;
  techniqueSlug: string;
};

function visibleClause(publishedOnly: boolean) {
  return publishedOnly ? " AND t.status = 'published'" : "";
}

export function listInstructionals(publishedOnly: boolean) {
  return all<{
    id: string;
    name: string;
    slug: string;
    instructor: string;
    notes: string;
    video_count: number;
  }>(
    `SELECT i.id, i.name, i.slug, i.instructor, i.notes,
            (
              SELECT COUNT(*)
              FROM technique_videos v
              JOIN techniques t ON t.id = v.technique_id
              WHERE v.instructional_id = i.id AND v.upload_status = 'ready'${visibleClause(publishedOnly)}
            ) AS video_count
     FROM instructionals i
     ORDER BY i.name COLLATE NOCASE`,
  )
    .map((row) => ({
      id: row.id,
      name: row.name,
      slug: row.slug,
      instructor: row.instructor,
      notes: row.notes,
      videoCount: row.video_count,
    }))
    .filter((row) => !publishedOnly || row.videoCount > 0);
}

export function instructionalBySlug(slug: string) {
  return get<{ id: string; name: string; slug: string; instructor: string; notes: string }>(
    "SELECT id, name, slug, instructor, notes FROM instructionals WHERE slug = ?",
    [slug],
  );
}

export function instructionalVideos(instructionalId: string, publishedOnly: boolean) {
  return all<{
    id: string;
    title: string;
    description: string;
    timestamp_notes: string;
    instructional_order: number;
    technique_id: string;
    technique_name: string;
    technique_slug: string;
  }>(
    `SELECT v.id, v.title, v.description, v.timestamp_notes, v.instructional_order,
            t.id AS technique_id, t.name AS technique_name, t.slug AS technique_slug
     FROM technique_videos v
     JOIN techniques t ON t.id = v.technique_id
     WHERE v.instructional_id = ? AND v.upload_status = 'ready'${visibleClause(publishedOnly)}
     ORDER BY v.instructional_order ASC, v.created_at ASC, t.name COLLATE NOCASE`,
    [instructionalId],
  ).map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    notes: parseJson<TimestampNote[]>(row.timestamp_notes, []),
    order: row.instructional_order,
    techniqueId: row.technique_id,
    techniqueName: row.technique_name,
    techniqueSlug: row.technique_slug,
  }));
}

export function unassignedVideos(publishedOnly: boolean) {
  return all<{ id: string; title: string; technique_name: string; technique_slug: string }>(
    `SELECT v.id, v.title, t.name AS technique_name, t.slug AS technique_slug
     FROM technique_videos v
     JOIN techniques t ON t.id = v.technique_id
     WHERE v.instructional_id IS NULL AND v.upload_status = 'ready'${visibleClause(publishedOnly)}
     ORDER BY t.name COLLATE NOCASE, v.sort_order ASC, v.created_at ASC`,
  ).map((row) => ({
    id: row.id,
    title: row.title,
    techniqueName: row.technique_name,
    techniqueSlug: row.technique_slug,
  }));
}

export function createInstructional(actor: Actor, input: { name: string; instructor?: string }) {
  assertWrite(actor);
  const name = input.name.trim();
  if (!name || name.length > 120) throw new ValidationError("Name the instructional.");
  const instructor = (input.instructor || "").trim().slice(0, 80);
  const id = newId("ins");
  const slug = uniqueSlug(name, (candidate) => Boolean(get("SELECT 1 AS ok FROM instructionals WHERE slug = ?", [candidate])));
  const stamp = nowIso();
  run(
    `INSERT INTO instructionals (id, name, slug, instructor, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, '', ?, ?)`,
    [id, name, slug, instructor, stamp, stamp],
  );
  audit(actor.id, "instructional.create", "instructional", id, `Added instructional ${name}.`);
  return { id, slug };
}

export function updateInstructional(actor: Actor, id: string, input: { name: string; instructor?: string; notes?: string }) {
  assertWrite(actor);
  const current = get<{ id: string }>("SELECT id FROM instructionals WHERE id = ?", [id]);
  if (!current) throw new NotFoundError();
  const name = input.name.trim();
  if (!name || name.length > 120) throw new ValidationError("Name the instructional.");
  const instructor = (input.instructor || "").trim().slice(0, 80);
  const notes = (input.notes || "").trim().slice(0, 2000);
  run("UPDATE instructionals SET name = ?, instructor = ?, notes = ?, updated_at = ? WHERE id = ?", [
    name,
    instructor,
    notes,
    nowIso(),
    id,
  ]);
  audit(actor.id, "instructional.update", "instructional", id, `Updated instructional ${name}.`);
}

export function deleteInstructional(actor: Actor, id: string) {
  assertWrite(actor);
  const current = get<{ name: string }>("SELECT name FROM instructionals WHERE id = ?", [id]);
  if (!current) throw new NotFoundError();
  tx(() => {
    run("UPDATE technique_videos SET instructional_id = NULL, instructional_order = 0 WHERE instructional_id = ?", [id]);
    run("DELETE FROM instructionals WHERE id = ?", [id]);
    audit(actor.id, "instructional.delete", "instructional", id, `Removed instructional ${current.name}. Videos stayed on their techniques.`);
  });
}

export function moveInstructionalVideo(actor: Actor, videoId: string, direction: -1 | 1) {
  assertWrite(actor);
  tx(() => {
    const video = get<{ id: string; instructional_id: string | null }>(
      "SELECT id, instructional_id FROM technique_videos WHERE id = ?",
      [videoId],
    );
    if (!video?.instructional_id) throw new NotFoundError();
    const siblings = all<{ id: string }>(
      `SELECT id FROM technique_videos
       WHERE instructional_id = ? AND upload_status = 'ready'
       ORDER BY instructional_order ASC, created_at ASC`,
      [video.instructional_id],
    );
    const index = siblings.findIndex((item) => item.id === videoId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= siblings.length) return;
    const next = siblings.slice();
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    next.forEach((item, order) => {
      run("UPDATE technique_videos SET instructional_order = ? WHERE id = ?", [order, item.id]);
    });
  });
}

export function placeVideoInInstructional(videoId: string, instructionalId: string | null) {
  if (instructionalId && !get("SELECT id FROM instructionals WHERE id = ?", [instructionalId])) {
    throw new ValidationError("Choose an instructional from the list.");
  }
  const current = get<{ instructional_id: string | null }>("SELECT instructional_id FROM technique_videos WHERE id = ?", [videoId]);
  if (!current) throw new NotFoundError();
  if ((current.instructional_id || null) === instructionalId) return;
  let order = 0;
  if (instructionalId) {
    const row = get<{ max_order: number | null }>(
      "SELECT MAX(instructional_order) AS max_order FROM technique_videos WHERE instructional_id = ?",
      [instructionalId],
    );
    order = (row?.max_order ?? -1) + 1;
  }
  run("UPDATE technique_videos SET instructional_id = ?, instructional_order = ? WHERE id = ?", [instructionalId, order, videoId]);
}
