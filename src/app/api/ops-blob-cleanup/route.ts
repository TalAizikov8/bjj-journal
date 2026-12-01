// TEMPORARY one-off route to delete migrated media from Vercel Blob after
// confirming each file is already in R2 at the same size. Guarded by a secret
// header (only its hash is in this file). Removed immediately after use.
import crypto from "node:crypto";
import { del, list } from "@vercel/blob";
import { NextResponse } from "next/server";
import { headObject } from "@/lib/s3";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const TOKEN_SHA256 = "80205457e0264cace748d1c936ce0459ce810fdcb9a408911af65982ba9b7f17";
const MEDIA_PREFIXES = ["videos/", "images/"];
const JOURNAL_PREFIX = "journal/";

function authorised(request: Request) {
  const given = crypto.createHash("sha256").update(request.headers.get("x-ops-token") || "").digest("hex");
  const a = Buffer.from(given);
  const b = Buffer.from(TOKEN_SHA256);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function isMediaKey(key: string) {
  return MEDIA_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function isJournalKey(key: string) {
  return key === "journal/app.db" || key === "journal/lock" || key.startsWith(JOURNAL_PREFIX);
}

async function listAllBlobs() {
  const out: { key: string; size: number }[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ cursor, limit: 1000 });
    out.push(...page.blobs.map((b) => ({ key: b.pathname, size: b.size })));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out;
}

async function classify(blobs: { key: string; size: number }[]) {
  const confirmed: { key: string; size: number }[] = [];
  const skippedMedia: { key: string; size: number; reason: string }[] = [];
  const journal: { key: string; size: number }[] = [];
  const other: { key: string; size: number }[] = [];
  for (const blob of blobs) {
    if (isJournalKey(blob.key)) {
      journal.push(blob);
      continue;
    }
    if (!isMediaKey(blob.key)) {
      other.push(blob);
      continue;
    }
    try {
      const remote = await headObject(blob.key);
      if (remote && remote.size === blob.size) confirmed.push(blob);
      else if (!remote) skippedMedia.push({ ...blob, reason: "missing-in-r2" });
      else skippedMedia.push({ ...blob, reason: `size-mismatch blob=${blob.size} r2=${remote.size}` });
    } catch (error) {
      skippedMedia.push({ ...blob, reason: error instanceof Error ? error.message : "r2-head-failed" });
    }
  }
  return { confirmed, skippedMedia, journal, other };
}

export async function POST(request: Request) {
  if (!authorised(request)) return new NextResponse("Not found", { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { action?: string; budgetMs?: number };
  try {
    if (body.action === "plan") {
      const blobs = await listAllBlobs();
      const { confirmed, skippedMedia, journal, other } = await classify(blobs);
      return NextResponse.json({
        blobTotal: blobs.length,
        confirmed: confirmed.length,
        confirmedBytes: confirmed.reduce((sum, b) => sum + b.size, 0),
        skippedMedia,
        journal,
        other,
      });
    }
    if (body.action === "delete") {
      const deadline = Date.now() + Math.min(Number(body.budgetMs) || 200_000, 250_000);
      const blobs = await listAllBlobs();
      const { confirmed, skippedMedia, journal, other } = await classify(blobs);
      const deleted: { key: string; size: number }[] = [];
      const failed: { key: string; size: number; reason: string }[] = [];
      let remaining = 0;
      for (const blob of confirmed) {
        if (isJournalKey(blob.key) || !isMediaKey(blob.key)) {
          failed.push({ ...blob, reason: "refused-non-media" });
          continue;
        }
        if (Date.now() > deadline) {
          remaining += 1;
          continue;
        }
        try {
          const remote = await headObject(blob.key);
          if (!remote || remote.size !== blob.size) {
            failed.push({ ...blob, reason: "recheck-failed" });
            continue;
          }
          await del(blob.key);
          deleted.push(blob);
        } catch (error) {
          failed.push({ ...blob, reason: error instanceof Error ? error.message : "delete-failed" });
        }
      }
      const after = await listAllBlobs();
      const leftoverMedia = after.filter((b) => isMediaKey(b.key)).map((b) => ({ key: b.key, size: b.size }));
      const journalAfter = after.filter((b) => isJournalKey(b.key)).map((b) => ({ key: b.key, size: b.size }));
      const otherAfter = after.filter((b) => !isMediaKey(b.key) && !isJournalKey(b.key)).map((b) => ({ key: b.key, size: b.size }));
      return NextResponse.json({
        deleted: deleted.length,
        deletedBytes: deleted.reduce((sum, b) => sum + b.size, 0),
        failed,
        remaining,
        skippedMedia,
        keptJournal: journalAfter,
        keptOther: otherAfter,
        leftoverMedia,
        journalBefore: journal,
        otherBefore: other,
        afterTotal: after.length,
      });
    }
    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "failed" }, { status: 500 });
  }
}
