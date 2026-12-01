// TEMPORARY one-off route that copies media from Vercel Blob to R2 using the
// deployment's own credentials. Guarded by a secret header (only its hash is here).
// It is removed right after the migration.
import crypto from "node:crypto";
import { get as blobGet, head, list } from "@vercel/blob";
import { NextResponse } from "next/server";
import { ensureAppReady } from "@/lib/bootstrap";
import { all, get, run, tx } from "@/lib/db";
import { persistJournal, pullJournal } from "@/lib/remote-journal";
import { deleteObject, headObject, presignPut, putObject } from "@/lib/s3";
import { newId, nowIso } from "@/lib/slug";
import { newDirectKey } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const TOKEN_SHA256 = "bc1f93d4da3db23b34e782c1b6c094c99652fe5e12342b4c75f9fe25cedd4b1f";
const TYPES: Record<string, string> = { mp4: "video/mp4", webm: "video/webm", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

function authorised(request: Request) {
  const given = crypto.createHash("sha256").update(request.headers.get("x-ops-token") || "").digest("hex");
  const a = Buffer.from(given);
  const b = Buffer.from(TOKEN_SHA256);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function listBlobs() {
  const out: { key: string; size: number }[] = [];
  for (const prefix of ["videos/", "images/"]) {
    let cursor: string | undefined;
    do {
      const page = await list({ prefix, cursor, limit: 1000 });
      out.push(...page.blobs.map((b) => ({ key: b.pathname, size: b.size })));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  }
  return out;
}

export async function POST(request: Request) {
  if (!authorised(request)) return new NextResponse("Not found", { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { action?: string; budgetMs?: number };
  const saved = { id: process.env.MEDIA_STORAGE_ACCESS_KEY_ID, secret: process.env.MEDIA_STORAGE_SECRET_ACCESS_KEY };
  const overrideId = request.headers.get("x-r2-id");
  const overrideSecret = request.headers.get("x-r2-secret");
  if (overrideId && overrideSecret && body.action !== "flip") {
    process.env.MEDIA_STORAGE_ACCESS_KEY_ID = overrideId;
    process.env.MEDIA_STORAGE_SECRET_ACCESS_KEY = overrideSecret;
  }
  try {
    if (body.action === "diag") {
      const lens = Object.fromEntries(["MEDIA_STORAGE_BUCKET", "MEDIA_STORAGE_ENDPOINT", "MEDIA_STORAGE_REGION", "MEDIA_STORAGE_ACCESS_KEY_ID", "MEDIA_STORAGE_SECRET_ACCESS_KEY", "MEDIA_STORAGE_PROVIDER"].map((k) => [k, { len: (process.env[k] || "").length, trimmedLen: (process.env[k] || "").trim().length, hex: /^[0-9a-f]+$/i.test((process.env[k] || "").trim()) }]));
      const blobs = await listBlobs();
      return NextResponse.json({ lens, sample: blobs.slice(0, 3), count: blobs.length });
    }
    if (body.action === "plan") {
      const blobs = await listBlobs();
      let inR2 = 0;
      let bytes = 0;
      for (const b of blobs) {
        bytes += b.size;
        const h = await headObject(b.key);
        if (h && h.size === b.size) inR2 += 1;
      }
      await ensureAppReady();
      const rows = all<{ tbl: string; provider: string; n: number }>(
        "SELECT 'videos' AS tbl, storage_provider AS provider, COUNT(*) AS n FROM technique_videos GROUP BY storage_provider UNION ALL SELECT 'images', storage_provider, COUNT(*) FROM technique_media GROUP BY storage_provider",
      );
      return NextResponse.json({ blobFiles: blobs.length, bytes, alreadyInR2: inR2, rows });
    }
    if (body.action === "backup") {
      const got = await blobGet("journal/app.db", { access: "private", useCache: false });
      if (!got?.stream) return NextResponse.json({ error: "no journal" }, { status: 500 });
      const bytes = Buffer.from(await new Response(got.stream).arrayBuffer());
      const key = `backups/app-${new Date().toISOString().replace(/[:.]/g, "-")}.db`;
      await putObject(key, bytes, "application/vnd.sqlite3");
      return NextResponse.json({ key, size: bytes.length });
    }
    if (body.action === "copy") {
      const deadline = Date.now() + Math.min(Number(body.budgetMs) || 200_000, 250_000);
      const blobs = await listBlobs();
      let copied = 0;
      let copiedBytes = 0;
      let skipped = 0;
      const failed: string[] = [];
      let remaining = 0;
      for (const b of blobs) {
        const h = await headObject(b.key);
        if (h && h.size === b.size) {
          skipped += 1;
          continue;
        }
        if (Date.now() > deadline) {
          remaining += 1;
          continue;
        }
        try {
          const r = await blobGet(b.key, { access: "private", useCache: false });
          if (!r?.stream) throw new Error("unreadable");
          const bytes = Buffer.from(await new Response(r.stream).arrayBuffer());
          const ext = b.key.split(".").pop()?.toLowerCase() || "";
          await putObject(b.key, bytes, TYPES[ext] || (b.key.startsWith("videos/") ? "video/mp4" : "application/octet-stream"));
          const after = await headObject(b.key);
          if (!after || after.size !== bytes.length || bytes.length !== b.size) throw new Error("size check failed");
          copied += 1;
          copiedBytes += bytes.length;
        } catch (error) {
          failed.push(`${b.key}: ${error instanceof Error ? error.message : "error"}`);
        }
      }
      return NextResponse.json({ total: blobs.length, copied, copiedBytes, skipped, remaining, failed });
    }
    if (body.action === "flip") {
      await pullJournal();
      await ensureAppReady();
      const rows = [
        ...all<{ tbl: string; id: string; storage_key: string }>("SELECT 'technique_videos' AS tbl, id, storage_key FROM technique_videos WHERE storage_provider = 'blob'"),
        ...all<{ tbl: string; id: string; storage_key: string }>("SELECT 'technique_media' AS tbl, id, storage_key FROM technique_media WHERE storage_provider = 'blob'"),
      ];
      const blobs = new Map((await listBlobs()).map((b) => [b.key, b.size]));
      const ready: typeof rows = [];
      const notReady: string[] = [];
      for (const row of rows) {
        const size = blobs.get(row.storage_key);
        const h = size === undefined ? null : await headObject(row.storage_key);
        if (h && h.size === size) ready.push(row);
        else notReady.push(row.storage_key);
      }
      tx(() => {
        for (const row of ready) run(`UPDATE ${row.tbl} SET storage_provider = 's3' WHERE id = ? AND storage_provider = 'blob'`, [row.id]);
      });
      await persistJournal();
      const now = await head("journal/app.db");
      return NextResponse.json({ flipped: ready.length, notReady, journalSize: now.size });
    }
    if (body.action === "probe-upload") {
      await pullJournal();
      await ensureAppReady();
      const tech = get<{ id: string }>("SELECT id FROM techniques WHERE status = 'published' LIMIT 1");
      if (!tech) throw new Error("no published technique");
      const key = newDirectKey("images", tech.id, "ops-probe.png");
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
      const signed = await presignPut(key, "image/png");
      const putRes = await fetch(signed.url, { method: "PUT", headers: signed.headers, body: png });
      const putStatus = putRes.status;
      const putErr = putStatus >= 300 ? (await putRes.text()).slice(0, 180) : "";
      const uploaded = await headObject(key);
      let imageId = "";
      let mediaStatus: number | null = null;
      let mediaIsSignedRedirect = false;
      let rangeStatus: number | null = null;
      let rowGone = false;
      let objectGone = false;
      try {
        if (putStatus >= 200 && putStatus < 300 && uploaded) {
          imageId = newId("img");
          tx(() => {
            run(
              `INSERT INTO technique_media (id, technique_id, step_id, media_type, storage_provider, storage_key, alt_text, mime_type, file_size, sort_order, created_at)
               VALUES (?, ?, NULL, 'image', 's3', ?, 'ops-probe-delete-me', 'image/png', ?, 9999, ?)`,
              [imageId, tech.id, key, png.length, nowIso()],
            );
          });
          await persistJournal();
          const mediaRes = await fetch(`https://bjj-journal-mu.vercel.app/api/media/images/${imageId}`, { redirect: "manual" });
          mediaStatus = mediaRes.status;
          const loc = mediaRes.headers.get("location") || "";
          const hostOk = loc.includes("r2.cloudflarestorage.com") && loc.includes("/bjj-journal-media/images/");
          mediaIsSignedRedirect = mediaStatus === 302 && hostOk && loc.includes("X-Amz-Signature");
          if (loc && hostOk) {
            const ranged = await fetch(loc, { headers: { Range: "bytes=0-16" } });
            rangeStatus = ranged.status;
          }
        }
      } finally {
        if (imageId) {
          run("DELETE FROM technique_media WHERE id = ?", [imageId]);
          await persistJournal();
        }
        await deleteObject(key).catch(() => undefined);
        rowGone = imageId ? !get("SELECT id FROM technique_media WHERE id = ?", [imageId]) : true;
        objectGone = !(await headObject(key));
      }
      return NextResponse.json({
        putStatus,
        putErr: putErr || undefined,
        uploadedSize: uploaded?.size ?? null,
        createdRow: Boolean(imageId),
        mediaStatus,
        mediaIsSignedRedirect,
        rangeStatus,
        rowGone,
        objectGone,
      });
    }
    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "failed", name: (error as { name?: string })?.name, status: (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode, stack: error instanceof Error ? error.stack?.split("\n").slice(0, 6) : undefined }, { status: 500 });
  } finally {
    if (saved.id === undefined) delete process.env.MEDIA_STORAGE_ACCESS_KEY_ID;
    else process.env.MEDIA_STORAGE_ACCESS_KEY_ID = saved.id;
    if (saved.secret === undefined) delete process.env.MEDIA_STORAGE_SECRET_ACCESS_KEY;
    else process.env.MEDIA_STORAGE_SECRET_ACCESS_KEY = saved.secret;
  }
}
