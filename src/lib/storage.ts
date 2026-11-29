import fs from "fs";
import path from "path";
import { audit } from "./audit";
import { all, run } from "./db";
import { newId, nowIso } from "./slug";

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
  if (provider === "s3") {
    throw new StorageError(
      "S3 storage is selected, but this server is not uploading to a bucket. The file was not saved on local disk instead. Set MEDIA_STORAGE_PROVIDER=local, or follow SETUP.md before sending real footage to cloud storage.",
    );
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
  const key = newKey(folder, extension);
  const full = safeJoin(storageRoot(), key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buffer);
  return { key, provider: "local" as const, size: buffer.length };
}

export function saveLocalFile(sourcePath: string, extension: string, folder: "videos" | "images") {
  assertStorageReady();
  const key = newKey(folder, extension);
  const full = safeJoin(storageRoot(), key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.copyFileSync(sourcePath, full);
  return { key, provider: "local" as const, size: fs.statSync(full).size };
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

export function listPendingDeletions() {
  return all<{ id: string; storage_key: string; error: string; created_at: string }>(
    "SELECT id, storage_key, error, created_at FROM media_deletions WHERE status = 'pending' ORDER BY created_at DESC LIMIT 50",
  );
}
