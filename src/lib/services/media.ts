import { audit } from "../audit";
import { VIDEO_TYPES } from "../constants";
import { all, get, run, tx } from "../db";
import { NotFoundError, PermissionError, ValidationError } from "../errors";
import { parseJson } from "../json";
import type { DetectedMedia } from "../media-sniff";
import { imageByteLimit, videoByteLimit } from "../settings";
import { placeVideoInInstructional } from "./instructionals";
import { newId, nowIso } from "../slug";
import { queueDeletion, saveBuffer, type StorageProvider } from "../storage";
import type { Actor, TimestampNote, VideoType } from "../types";

function assertWrite(actor: Actor) {
  if (actor.role === "viewer") throw new PermissionError();
}

function assertTechnique(id: string) {
  const row = get<{ id: string; name: string }>("SELECT id, name FROM techniques WHERE id = ?", [id]);
  if (!row) throw new NotFoundError("Save the technique before adding media.");
  return row;
}

export function listVideos(techniqueId: string) {
  return all<{
    id: string;
    title: string;
    description: string;
    video_type: string;
    mime_type: string;
    file_size: number;
    duration_seconds: number | null;
    width: number | null;
    height: number | null;
    sort_order: number;
    is_primary: number;
    upload_status: string;
    timestamp_notes: string;
    original_filename: string;
    created_at: string;
    instructional_id: string | null;
    instructional_name: string | null;
    instructional_slug: string | null;
  }>(
    `SELECT v.id, v.title, v.description, v.video_type, v.mime_type, v.file_size, v.duration_seconds, v.width, v.height, v.sort_order,
            v.is_primary, v.upload_status, v.timestamp_notes, v.original_filename, v.created_at, v.instructional_id,
            i.name AS instructional_name, i.slug AS instructional_slug
     FROM technique_videos v
     LEFT JOIN instructionals i ON i.id = v.instructional_id
     WHERE v.technique_id = ?
     ORDER BY v.is_primary DESC, v.sort_order ASC, v.created_at ASC`,
    [techniqueId],
  ).map((row) => ({
    ...row,
    isPrimary: row.is_primary === 1,
    notes: parseJson<TimestampNote[]>(row.timestamp_notes, []),
  }));
}

export function listImages(techniqueId: string) {
  return all<{
    id: string;
    step_id: string | null;
    alt_text: string;
    mime_type: string;
    media_type: string;
    file_size: number;
    sort_order: number;
  }>(
    "SELECT id, step_id, alt_text, mime_type, media_type, file_size, sort_order FROM technique_media WHERE technique_id = ? ORDER BY sort_order, created_at",
    [techniqueId],
  );
}

export function addVideo(
  actor: Actor,
  input: {
    techniqueId: string;
    title: string;
    videoType: string;
    description?: string;
    originalFilename: string;
    buffer?: Buffer;
    savedFile?: { key: string; provider: StorageProvider; size: number };
    detected: Extract<DetectedMedia, { kind: "video" }>;
    replaceVideoId?: string | null;
  },
) {
  assertWrite(actor);
  const technique = assertTechnique(input.techniqueId);
  const size = input.savedFile?.size ?? input.buffer?.length ?? 0;
  if (size > videoByteLimit()) {
    throw new ValidationError(`That video is larger than the ${Math.round(videoByteLimit() / (1024 * 1024))} MB limit.`);
  }
  if (!VIDEO_TYPES.some((item) => item.value === input.videoType)) {
    throw new ValidationError("Choose a video label such as Main demonstration or Detail.");
  }
  const saved = input.savedFile ?? (input.buffer ? saveBuffer(input.buffer, input.detected.extension, "videos") : null);
  if (!saved) throw new ValidationError("No video file was received.");
  try {
    return tx(() => {
      const existingPrimary = get<{ id: string }>("SELECT id FROM technique_videos WHERE technique_id = ? AND is_primary = 1", [input.techniqueId]);
      const sortRow = get<{ max_order: number | null }>("SELECT MAX(sort_order) AS max_order FROM technique_videos WHERE technique_id = ?", [input.techniqueId]);
      const id = newId("vid");
      const makePrimary = !existingPrimary || Boolean(input.replaceVideoId && existingPrimary.id === input.replaceVideoId);
      if (makePrimary) run("UPDATE technique_videos SET is_primary = 0 WHERE technique_id = ?", [input.techniqueId]);
      run(
        `INSERT INTO technique_videos (
          id, technique_id, title, description, video_type, storage_provider, storage_key, thumbnail_key, original_filename,
          mime_type, file_size, duration_seconds, width, height, sort_order, is_primary, upload_status, timestamp_notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, NULL, NULL, NULL, ?, ?, 'ready', '[]', ?)`,
        [
          id,
          input.techniqueId,
          input.title.trim() || technique.name,
          input.description?.trim() || "",
          input.videoType,
          saved.provider,
          saved.key,
          input.originalFilename,
          input.detected.mime,
          size,
          (sortRow?.max_order ?? -1) + 1,
          makePrimary ? 1 : 0,
          nowIso(),
        ],
      );
      if (input.replaceVideoId) removeVideoRecord(actor, input.replaceVideoId, false);
      audit(actor.id, "video.upload", "video", id, `Uploaded video for ${technique.name}.`);
      return id;
    });
  } catch (error) {
    queueDeletion(saved.provider, saved.key, actor.id);
    throw error;
  }
}

function removeVideoRecord(actor: Actor, videoId: string, writeAudit: boolean) {
  const row = get<{ id: string; technique_id: string; title: string; storage_provider: string; storage_key: string; is_primary: number }>(
    "SELECT id, technique_id, title, storage_provider, storage_key, is_primary FROM technique_videos WHERE id = ?",
    [videoId],
  );
  if (!row) return;
  run("DELETE FROM technique_videos WHERE id = ?", [videoId]);
  if (row.is_primary === 1) {
    const next = get<{ id: string }>("SELECT id FROM technique_videos WHERE technique_id = ? ORDER BY sort_order LIMIT 1", [row.technique_id]);
    if (next) run("UPDATE technique_videos SET is_primary = 1 WHERE id = ?", [next.id]);
  }
  queueDeletion(row.storage_provider, row.storage_key, actor.id);
  if (writeAudit) audit(actor.id, "video.delete", "video", videoId, `Removed video ${row.title}.`);
}

export function deleteVideo(actor: Actor, videoId: string) {
  assertWrite(actor);
  tx(() => removeVideoRecord(actor, videoId, true));
}

export function updateVideo(actor: Actor, videoId: string, input: { title: string; videoType: VideoType; description: string; notes: TimestampNote[]; isPrimary: boolean; instructionalId?: string | null; durationSeconds?: number | null; width?: number | null; height?: number | null }) {
  assertWrite(actor);
  const row = get<{ technique_id: string }>("SELECT technique_id FROM technique_videos WHERE id = ?", [videoId]);
  if (!row) throw new NotFoundError();
  const notes = input.notes
    .filter((note) => note.note.trim() && Number.isFinite(note.seconds) && note.seconds >= 0)
    .slice(0, 40)
    .map((note) => ({ seconds: Math.round(note.seconds * 10) / 10, note: note.note.trim().slice(0, 200) }));
  tx(() => {
    if (input.isPrimary) run("UPDATE technique_videos SET is_primary = 0 WHERE technique_id = ?", [row.technique_id]);
    if (input.instructionalId !== undefined) placeVideoInInstructional(videoId, input.instructionalId || null);
    run(
      `UPDATE technique_videos SET title = ?, video_type = ?, description = ?, timestamp_notes = ?, is_primary = ?,
        duration_seconds = COALESCE(?, duration_seconds), width = COALESCE(?, width), height = COALESCE(?, height)
       WHERE id = ?`,
      [
        input.title.trim() || "Demonstration",
        input.videoType,
        input.description.trim(),
        JSON.stringify(notes),
        input.isPrimary ? 1 : 0,
        input.durationSeconds ?? null,
        input.width ?? null,
        input.height ?? null,
        videoId,
      ],
    );
  });
}

export function getVideoFile(id: string) {
  return get<{
    id: string;
    technique_id: string;
    storage_provider: string;
    storage_key: string;
    mime_type: string;
    file_size: number;
    upload_status: string;
    title: string;
  }>("SELECT id, technique_id, storage_provider, storage_key, mime_type, file_size, upload_status, title FROM technique_videos WHERE id = ?", [id]);
}

export function addImage(
  actor: Actor,
  input: {
    techniqueId: string;
    stepId?: string | null;
    altText: string;
    originalFilename: string;
    buffer?: Buffer;
    savedFile?: { key: string; provider: StorageProvider; size: number };
    detected: Extract<DetectedMedia, { kind: "image" }>;
    makeCover?: boolean;
    /** Save the image only when the technique has no library still yet. */
    coverIfEmpty?: boolean;
    mediaType?: "image" | "video_still";
  },
) {
  assertWrite(actor);
  assertTechnique(input.techniqueId);
  const size = input.savedFile?.size ?? input.buffer?.length ?? 0;
  if (size > imageByteLimit()) {
    throw new ValidationError(`That image is larger than the ${Math.round(imageByteLimit() / (1024 * 1024))} MB limit.`);
  }
  const mediaType = input.mediaType === "video_still" ? "video_still" : "image";
  const saved = input.savedFile ?? (input.buffer ? saveBuffer(input.buffer, input.detected.extension, "images") : null);
  if (!saved) throw new ValidationError("No image file was received.");
  if (input.coverIfEmpty && !input.makeCover) {
    const existing = get<{ cover_media_id: string | null }>("SELECT cover_media_id FROM techniques WHERE id = ?", [input.techniqueId]);
    if (existing?.cover_media_id) {
      queueDeletion(saved.provider, saved.key, actor.id);
      return existing.cover_media_id;
    }
  }
  try {
    const removed = tx(() => {
      const id = newId("img");
      const sort = get<{ max_order: number | null }>("SELECT MAX(sort_order) AS max_order FROM technique_media WHERE technique_id = ?", [input.techniqueId]);
      run(
        `INSERT INTO technique_media (id, technique_id, step_id, media_type, storage_provider, storage_key, alt_text, mime_type, file_size, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.techniqueId,
          input.stepId || null,
          mediaType,
          saved.provider,
          saved.key,
          input.altText.trim(),
          input.detected.mime,
          size,
          (sort?.max_order ?? -1) + 1,
          nowIso(),
        ],
      );
      const previous = mediaType === "video_still"
        ? all<{ id: string; storage_provider: string; storage_key: string }>(
          "SELECT id, storage_provider, storage_key FROM technique_media WHERE technique_id = ? AND media_type = 'video_still' AND id <> ?",
          [input.techniqueId, id],
        )
        : [];
      for (const old of previous) {
        run("UPDATE techniques SET cover_media_id = NULL WHERE cover_media_id = ?", [old.id]);
        run("DELETE FROM technique_media WHERE id = ?", [old.id]);
      }
      const cover = get<{ cover_media_id: string | null }>("SELECT cover_media_id FROM techniques WHERE id = ?", [input.techniqueId]);
      if (input.makeCover || (input.coverIfEmpty && !cover?.cover_media_id)) {
        run("UPDATE techniques SET cover_media_id = ?, updated_at = ? WHERE id = ?", [id, nowIso(), input.techniqueId]);
      }
      audit(actor.id, "image.upload", "image", id, mediaType === "video_still" ? "Saved a still from the video." : "Uploaded an image.");
      return { id, previous };
    });
    for (const old of removed.previous) queueDeletion(old.storage_provider, old.storage_key, actor.id);
    return removed.id;
  } catch (error) {
    queueDeletion(saved.provider, saved.key, actor.id);
    throw error;
  }
}

export function deleteImage(actor: Actor, imageId: string) {
  assertWrite(actor);
  const row = get<{ id: string; technique_id: string; storage_provider: string; storage_key: string }>(
    "SELECT id, technique_id, storage_provider, storage_key FROM technique_media WHERE id = ?",
    [imageId],
  );
  if (!row) throw new NotFoundError();
  tx(() => {
    run("UPDATE techniques SET cover_media_id = NULL WHERE cover_media_id = ?", [imageId]);
    run("DELETE FROM technique_media WHERE id = ?", [imageId]);
    audit(actor.id, "image.delete", "image", imageId, "Removed an image.");
  });
  queueDeletion(row.storage_provider, row.storage_key, actor.id);
}

export function getImageFile(id: string) {
  return get<{ id: string; technique_id: string; storage_provider: string; storage_key: string; mime_type: string; file_size: number; alt_text: string }>(
    "SELECT id, technique_id, storage_provider, storage_key, mime_type, file_size, alt_text FROM technique_media WHERE id = ?",
    [id],
  );
}

export function setCover(actor: Actor, techniqueId: string, imageId: string | null) {
  assertWrite(actor);
  if (imageId) {
    const image = get("SELECT id FROM technique_media WHERE id = ? AND technique_id = ?", [imageId, techniqueId]);
    if (!image) throw new ValidationError("That image does not belong to this technique.");
  }
  run("UPDATE techniques SET cover_media_id = ?, updated_at = ? WHERE id = ?", [imageId, nowIso(), techniqueId]);
}
