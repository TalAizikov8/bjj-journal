#!/usr/bin/env node
// Copy every videos/ and images/ object from Vercel Blob to an S3-compatible bucket
// (Cloudflare R2) under the same key, then mark those rows storage_provider = 's3'
// in the journal database.
//
// Dry run by default: nothing is copied or written until you pass --apply.
//
//   node --env-file=.env.migrate scripts/migrate-blob-to-r2.mjs            # dry run
//   node --env-file=.env.migrate scripts/migrate-blob-to-r2.mjs --apply    # do it
//
// Needs Node 22.13+ (node:sqlite), BLOB_READ_WRITE_TOKEN and the MEDIA_STORAGE_* variables.
// By default the journal is the shared Blob copy (journal/app.db) the live site uses.
// Pass --db ./data/app.db to update a local SQLite file instead.
//
// Blob objects are left in place. Delete them yourself once the site plays from R2.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { del, get, head, list, put } from "@vercel/blob";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const JOURNAL_KEY = "journal/app.db";
const LOCK_KEY = "journal/lock";
const PREFIXES = ["videos/", "images/"];
const TYPES = { mp4: "video/mp4", webm: "video/webm", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const dbIndex = args.indexOf("--db");
const localDb = dbIndex >= 0 ? args[dbIndex + 1] : "";
if (args.includes("--help") || (dbIndex >= 0 && !localDb)) {
  console.log("Usage: node scripts/migrate-blob-to-r2.mjs [--apply] [--db ./data/app.db]");
  process.exit(dbIndex >= 0 && !localDb ? 1 : 0);
}

function need(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`Missing ${name}. Set it in the environment (for example with --env-file).`);
    process.exit(1);
  }
  return value;
}

need("BLOB_READ_WRITE_TOKEN");
const bucket = need("MEDIA_STORAGE_BUCKET");
const s3 = new S3Client({
  region: process.env.MEDIA_STORAGE_REGION?.trim() || "auto",
  endpoint: need("MEDIA_STORAGE_ENDPOINT"),
  forcePathStyle: process.env.MEDIA_STORAGE_FORCE_PATH_STYLE !== "false",
  credentials: {
    accessKeyId: need("MEDIA_STORAGE_ACCESS_KEY_ID"),
    secretAccessKey: need("MEDIA_STORAGE_SECRET_ACCESS_KEY"),
  },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

const mb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

async function listBlobs() {
  const all = [];
  for (const prefix of PREFIXES) {
    let cursor;
    do {
      const page = await list({ prefix, cursor, limit: 1000 });
      all.push(...page.blobs.map((blob) => ({ key: blob.pathname, size: blob.size })));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }
  return all;
}

async function r2Size(key) {
  try {
    const result = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return Number(result.ContentLength ?? 0);
  } catch (error) {
    if (error?.$metadata?.httpStatusCode === 404 || error?.name === "NotFound" || error?.name === "NoSuchKey") return null;
    throw error;
  }
}

async function readBlob(key) {
  const result = await get(key, { access: "private", useCache: false });
  if (!result?.stream) throw new Error(`Blob ${key} could not be read.`);
  return { bytes: Buffer.from(await new Response(result.stream).arrayBuffer()), etag: result.blob?.etag || "" };
}

async function copy(key) {
  const { bytes } = await readBlob(key);
  const ext = key.split(".").pop()?.toLowerCase() || "";
  await s3.send(new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    Body: bytes,
    ContentLength: bytes.length,
    ContentType: TYPES[ext] || (key.startsWith("videos/") ? "video/mp4" : "application/octet-stream"),
  }));
  return bytes.length;
}

async function acquireLock() {
  const owner = crypto.randomUUID();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      await put(LOCK_KEY, JSON.stringify({ owner, expires: Date.now() + 60_000 }), {
        access: "private", addRandomSuffix: false, allowOverwrite: false, contentType: "application/json", cacheControlMaxAge: 0,
      });
      return owner;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error("The journal is locked by the live site. Try again in a minute.");
}

async function main() {
  console.log(apply ? "APPLY: copying files and updating the journal." : "DRY RUN: nothing will be copied or written. Add --apply to migrate.");

  // 1. The journal.
  let dbFile = localDb ? path.resolve(localDb) : "";
  let journalEtag = "";
  if (!dbFile) {
    const journal = await readBlob(JOURNAL_KEY);
    journalEtag = journal.etag;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bjj-migrate-"));
    dbFile = path.join(dir, "app.db");
    fs.writeFileSync(dbFile, journal.bytes);
    const backup = path.resolve(`journal-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
    fs.writeFileSync(backup, journal.bytes);
    console.log(`Journal: Blob ${JOURNAL_KEY} (${mb(journal.bytes.length)}). Backup saved to ${backup}`);
  } else {
    if (!fs.existsSync(dbFile)) throw new Error(`No database at ${dbFile}`);
    console.log(`Journal: local file ${dbFile}`);
  }
  const db = new DatabaseSync(dbFile);
  const rows = [
    ...db.prepare("SELECT 'technique_videos' AS tbl, id, storage_key FROM technique_videos WHERE storage_provider = 'blob'").all(),
    ...db.prepare("SELECT 'technique_media' AS tbl, id, storage_key FROM technique_media WHERE storage_provider = 'blob'").all(),
  ];

  // 2. The files.
  const blobs = await listBlobs();
  const total = blobs.reduce((sum, blob) => sum + blob.size, 0);
  console.log(`Blob files: ${blobs.length} under ${PREFIXES.join(" and ")} (${mb(total)}). Journal rows on Blob: ${rows.length}.`);
  const blobKeys = new Set(blobs.map((blob) => blob.key));
  const missing = rows.filter((row) => !blobKeys.has(row.storage_key));
  if (missing.length) console.warn(`Warning: ${missing.length} journal rows point at files that are not in Blob. They stay on 'blob'.`);

  const inR2 = new Set();
  let copied = 0;
  let copiedBytes = 0;
  let failed = 0;
  for (const [index, blob] of blobs.entries()) {
    const label = `[${index + 1}/${blobs.length}] ${blob.key} (${mb(blob.size)})`;
    try {
      const existing = await r2Size(blob.key);
      if (existing === blob.size) {
        inR2.add(blob.key);
        console.log(`${label}: already in R2`);
        continue;
      }
      if (!apply) {
        console.log(`${label}: would copy`);
        continue;
      }
      const size = await copy(blob.key);
      if ((await r2Size(blob.key)) !== size) throw new Error("size check after copy failed");
      inR2.add(blob.key);
      copied += 1;
      copiedBytes += size;
      console.log(`${label}: copied`);
    } catch (error) {
      failed += 1;
      console.error(`${label}: FAILED ${error instanceof Error ? error.message : error}`);
    }
  }

  // 3. The rows. Only files verified in R2 move to 's3'.
  const ready = rows.filter((row) => inR2.has(row.storage_key));
  const pending = rows.filter((row) => blobKeys.has(row.storage_key) && !inR2.has(row.storage_key));
  console.log(`Rows ready for s3: ${ready.length}. Rows still waiting on a copy: ${pending.length}.`);
  if (!apply) {
    console.log(`Dry run done. --apply would copy ${blobs.length - inR2.size} files and switch ${rows.length - missing.length} rows to s3.`);
    db.close();
    return;
  }
  if (!ready.length) {
    console.log("No rows to update.");
    db.close();
    return;
  }

  let owner = "";
  if (!localDb) {
    owner = await acquireLock();
    const now = await head(JOURNAL_KEY);
    if (journalEtag && now.etag !== journalEtag) {
      await del(LOCK_KEY).catch(() => undefined);
      db.close();
      throw new Error("The live journal changed while files were copying. Run the script again; copied files are skipped.");
    }
  }
  try {
    db.exec("BEGIN IMMEDIATE");
    const update = {
      technique_videos: db.prepare("UPDATE technique_videos SET storage_provider = 's3' WHERE id = ? AND storage_provider = 'blob'"),
      technique_media: db.prepare("UPDATE technique_media SET storage_provider = 's3' WHERE id = ? AND storage_provider = 'blob'"),
    };
    for (const row of ready) update[row.tbl].run(row.id);
    db.exec("COMMIT");
    db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    db.close();
    if (!localDb) {
      await put(JOURNAL_KEY, fs.readFileSync(dbFile), {
        access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/vnd.sqlite3", cacheControlMaxAge: 0,
      });
    }
  } finally {
    if (owner) await del(LOCK_KEY).catch(() => undefined);
  }
  console.log(`Done. Copied ${copied} files (${mb(copiedBytes)}), ${failed} failed. Switched ${ready.length} rows to s3.`);
  if (failed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
