import crypto from "crypto";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { BlobNotFoundError, del, get, head, put } from "@vercel/blob";
import { checkpointDb, clearJournalDirty, closeDb, databaseFile, journalDirty, markJournalDirty } from "./db";
import { flushRemoteDeletions } from "./storage";

const JOURNAL_KEY = "journal/app.db";
const LOCK_KEY = "journal/lock";
const FRESH_MS = 800;

let memoryEtag = "";
/** SHA-256 of the SQLite bytes this instance last downloaded or uploaded, so an unchanged file is never re-sent. */
let syncedHash = "";
let pulling: Promise<void> | null = null;
let freshUntil = 0;

function sha256(bytes: Uint8Array) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

/** The journal travels gzip-compressed. SQLite files shrink a lot, and every byte counts against Fast Origin Transfer. */
export function encodeJournal(bytes: Uint8Array) {
  return zlib.gzipSync(bytes, { level: 9 });
}

/** Reads a gzip file or a raw SQLite file, so a journal saved by the older uncompressed code still opens. */
export function decodeJournal(bytes: Uint8Array) {
  if (bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) return zlib.gunzipSync(bytes);
  return Buffer.from(bytes);
}

export function journalIsRemote() {
  return process.env.JOURNAL_STORE === "blob" && Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function markFresh() {
  freshUntil = Date.now() + FRESH_MS;
}

export function pullJournal() {
  if (!journalIsRemote()) return Promise.resolve();
  const file = databaseFile();
  if (journalDirty() && fs.existsSync(file)) return Promise.resolve();
  if (Date.now() < freshUntil && fs.existsSync(file)) return Promise.resolve();
  if (!pulling) {
    pulling = doPull().finally(() => {
      pulling = null;
    });
  }
  return pulling;
}

async function doPull() {
  let etag = "";
  try {
    etag = (await head(JOURNAL_KEY)).etag;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return;
    throw error;
  }
  const file = databaseFile();
  if (etag && etag === memoryEtag && fs.existsSync(file)) {
    markFresh();
    return;
  }
  const result = await get(JOURNAL_KEY, { access: "private", useCache: false, ifNoneMatch: memoryEtag && fs.existsSync(file) ? memoryEtag : undefined });
  if (!result) return;
  if (result.statusCode === 304) {
    memoryEtag = etag;
    markFresh();
    return;
  }
  const downloaded = Buffer.from(await new Response(result.stream).arrayBuffer());
  const bytes = decodeJournal(downloaded);
  console.info(`journal pull: ${downloaded.length} bytes transferred, ${bytes.length} bytes on disk`);
  if (journalDirty()) return;
  closeDb();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.download`;
  fs.writeFileSync(tmp, bytes);
  fs.renameSync(tmp, file);
  for (const suffix of ["-wal", "-shm"]) fs.rmSync(file + suffix, { force: true });
  memoryEtag = result.blob.etag || etag;
  syncedHash = sha256(bytes);
  markFresh();
}

export async function persistJournal() {
  await flushRemoteDeletions();
  if (!journalIsRemote()) return;
  if (!journalDirty()) return;
  const owner = await acquireLock();
  try {
    for (let pass = 0; pass < 3 && journalDirty(); pass += 1) {
      const file = databaseFile();
      if (!fs.existsSync(file)) return;
      checkpointDb();
      const bytes = fs.readFileSync(file);
      clearJournalDirty();
      const hash = sha256(bytes);
      if (hash === syncedHash) continue;
      try {
        const body = encodeJournal(bytes);
        const saved = await put(JOURNAL_KEY, body, {
          access: "private",
          addRandomSuffix: false,
          allowOverwrite: true,
          contentType: "application/gzip",
          cacheControlMaxAge: 0,
        });
        console.info(`journal push: ${body.length} bytes transferred, ${bytes.length} bytes on disk`);
        memoryEtag = saved.etag;
        syncedHash = hash;
        markFresh();
      } catch (error) {
        markJournalDirty();
        throw error;
      }
    }
  } finally {
    if (owner) await releaseLock(owner);
  }
}

async function acquireLock() {
  const owner = crypto.randomUUID();
  const expires = Date.now() + 20_000;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      await put(LOCK_KEY, JSON.stringify({ owner, expires }), {
        access: "private",
        addRandomSuffix: false,
        allowOverwrite: false,
        contentType: "application/json",
        cacheControlMaxAge: 0,
      });
      return owner;
    } catch {
      const current = await readLock();
      if (!current || Number(current.expires || 0) < Date.now()) {
        await del(LOCK_KEY).catch(() => undefined);
        continue;
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  return "";
}

async function releaseLock(owner: string) {
  const current = await readLock();
  if (!current || current.owner === owner) await del(LOCK_KEY).catch(() => undefined);
}

async function readLock() {
  const result = await get(LOCK_KEY, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  try {
    return JSON.parse(Buffer.from(await new Response(result.stream).arrayBuffer()).toString("utf8")) as { owner?: string; expires?: number };
  } catch {
    return null;
  }
}
