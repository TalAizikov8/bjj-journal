import fs from "fs";
import path from "path";
import { BlobNotFoundError, del, put } from "@vercel/blob";
import { audit } from "./audit";
import { all, run } from "./db";
import { deleteObject, missingS3Env, putObject, s3Configured } from "./s3";
import { newId, nowIso } from "./slug";

export type StorageProvider = "local" | "blob" | "s3";
export type StoredFile = { key: string; provider: StorageProvider; size: number };

export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StorageError";
  }
}

export function storageProvider() {
  return process.env.MEDIA_STORAGE_PROVIDER || "local";
}

export function storageRoot() {
  return path.resolve(process.env.MEDIA_LOCAL_DIR || path.join(process.cwd(), "data", "uploads"));
}

export function assertStorageReady() {
  const provider = storageProvider();
  if (provider === "local") return;
  if (provider === "blob") {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      throw new StorageError("Video storage is not configured. The file was not saved.");
    }
    return;
  }
  if (provider === "s3") {
    const missing = missingS3Env();
    if (missing.length) {
      throw new StorageError(
        `S3 storage is selected, but ${missing.join(", ")} is not set. The file was not saved on local disk instead.`,
      );
    }
    return;
  }
  throw new StorageError(`Storage provider "${provider}" is not available. The file was not saved.`);
}

export function safeJoin(root: string, key: string) {
  if (!key || key.includes("..") || path.isAbsolute(key) || key.includes("\\")) {
    throw new StorageError("That file reference is not valid.");
  }
  const full = path.resolve(root, key);
  const base = path.resolve(root);
  if (full !== base && !full.startsWith(base + path.sep)) {
    throw new StorageError("That file reference is not valid.");
  }
  return full;
}

function newKey(folder: "videos" | "images", extension: string) {
  const now = new Date();
  return path.posix.join(
    folder,
    String(now.getUTCFullYear()),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    `${crypto.randomUUID()}.${extension}`,
  );
}

export function saveBuffer(buffer: Buffer, extension: string, folder: "videos" | "images") {
  assertStorageReady();
  if (storageProvider() === "blob" || storageProvider() === "s3") {
    throw new StorageError("Send this file directly to storage. The server did not keep a copy.");
  }
  const key = newKey(folder, extension);
  const full = safeJoin(storageRoot(), key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buffer);
  return { key, provider: "local" as const, size: buffer.length };
}

export async function saveLocalFile(sourcePath: string, extension: string, folder: "videos" | "images"): Promise<StoredFile> {
  assertStorageReady();
  const key = newKey(folder, extension);
  if (storageProvider() === "blob") {
    const body = fs.readFileSync(sourcePath);
    await put(key, body, { access: "private", addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 60 * 60 });
    return { key, provider: "blob", size: body.length };
  }
  if (storageProvider() === "s3") {
    const body = fs.readFileSync(sourcePath);
    await putObject(key, body, contentTypeFor(extension));
    return { key, provider: "s3", size: body.length };
  }
  const full = safeJoin(storageRoot(), key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.copyFileSync(sourcePath, full);
  return { key, provider: "local", size: fs.statSync(full).size };
}

function contentTypeFor(extension: string) {
  const types: Record<string, string> = {
    mp4: "video/mp4",
    webm: "video/webm",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
  };
  return types[extension.toLowerCase()] || "application/octet-stream";
}

/** How the browser should send large files: straight to Blob, straight to S3/R2, or through this server. */
export function directUploads(): "blob" | "s3" | false {
  const provider = storageProvider();
  if (provider === "blob" || provider === "s3") return provider;
  return false;
}

/** Keys for files the browser sends straight to S3/R2. */
export function newDirectKey(folder: "videos" | "images", techniqueId: string, filename: string) {
  const safe = filename.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/\.{2,}/g, ".").replace(/^[.-]+/, "").slice(0, 80) || "upload";
  return assertBlobMediaKey(path.posix.join(folder, techniqueId, `${crypto.randomUUID()}-${safe}`));
}

export function assertBlobMediaKey(key: string) {
  const normalized = key.replace(/\\/g, "/");
  if (!normalized || normalized.length > 240 || normalized.startsWith("/") || normalized.includes("..") || normalized.includes("//")) {
    throw new StorageError("That file reference is not valid.");
  }
  if (!(normalized.startsWith("videos/") || normalized.startsWith("images/"))) {
    throw new StorageError("That file reference is not valid.");
  }
  if (normalized.split("/").some((part) => !part || part === "." || part === "..")) {
    throw new StorageError("That file reference is not valid.");
  }
  return normalized;
}

export function fileInfo(key: string) {
  const full = safeJoin(storageRoot(), key);
  if (!fs.existsSync(full)) return null;
  return { full, size: fs.statSync(full).size };
}

export function queueDeletion(provider: string, key: string, actorId: string | null) {
  const id = newId("del");
  run(
    `INSERT INTO media_deletions (id, storage_provider, storage_key, status, error, created_at)
     VALUES (?, ?, ?, 'pending', '', ?)`,
    [id, provider, key, nowIso()],
  );
  return cleanupDeletion(id, actorId);
}

export function cleanupDeletion(id: string, actorId: string | null) {
  const row = all<{ id: string; storage_provider: string; storage_key: string }>(
    "SELECT id, storage_provider, storage_key FROM media_deletions WHERE id = ? AND status = 'pending'",
    [id],
  )[0];
  if (!row) return false;
  try {
    // Remote files are removed by flushRemoteDeletions, which can await the network.
    if (row.storage_provider === "blob" || row.storage_provider === "s3") return false;
    if (row.storage_provider !== "local") {
      throw new StorageError("This file is not on local disk, so it was left in the cleanup queue.");
    }
    const full = safeJoin(storageRoot(), row.storage_key);
    if (fs.existsSync(full)) fs.unlinkSync(full);
    run("UPDATE media_deletions SET status = 'deleted', deleted_at = ?, error = '' WHERE id = ?", [nowIso(), id]);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Cleanup failed";
    run("UPDATE media_deletions SET error = ? WHERE id = ?", [message, id]);
    audit(actorId, "media.cleanup_failed", "media", id, message);
    return false;
  }
}

export function retryPendingDeletions(actorId: string | null) {
  const pending = all<{ id: string }>("SELECT id FROM media_deletions WHERE status = 'pending'");
  let deleted = 0;
  for (const row of pending) {
    if (cleanupDeletion(row.id, actorId)) deleted += 1;
  }
  return { pending: pending.length, deleted };
}

/** Removes queued Blob and S3/R2 files. Each provider is skipped when its credentials are absent. */
export async function flushRemoteDeletions() {
  if (process.env.BLOB_READ_WRITE_TOKEN) await flushBlobDeletions();
  if (s3Configured()) await flushS3Deletions();
}

async function flushS3Deletions() {
  const pending = all<{ id: string; storage_key: string }>(
    "SELECT id, storage_key FROM media_deletions WHERE status = 'pending' AND storage_provider = 's3'",
  );
  for (const row of pending) {
    try {
      await deleteObject(row.storage_key);
      run("UPDATE media_deletions SET status = 'deleted', deleted_at = ?, error = '' WHERE id = ?", [nowIso(), row.id]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Cleanup failed";
      run("UPDATE media_deletions SET error = ? WHERE id = ?", [message, row.id]);
    }
  }
}

export async function flushBlobDeletions() {
  const pending = all<{ id: string; storage_key: string }>(
    "SELECT id, storage_key FROM media_deletions WHERE status = 'pending' AND storage_provider = 'blob'",
  );
  for (const row of pending) {
    try {
      await del(row.storage_key);
      run("UPDATE media_deletions SET status = 'deleted', deleted_at = ?, error = '' WHERE id = ?", [nowIso(), row.id]);
    } catch (error) {
      if (error instanceof BlobNotFoundError) {
        run("UPDATE media_deletions SET status = 'deleted', deleted_at = ?, error = '' WHERE id = ?", [nowIso(), row.id]);
        continue;
      }
      const message = error instanceof Error ? error.message : "Cleanup failed";
      run("UPDATE media_deletions SET error = ? WHERE id = ?", [message, row.id]);
    }
  }
}

export function listPendingDeletions() {
  return all<{ id: string; storage_key: string; error: string; created_at: string }>(
    "SELECT id, storage_key, error, created_at FROM media_deletions WHERE status = 'pending' ORDER BY created_at DESC LIMIT 50",
  );
}
