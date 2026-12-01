import fs from "fs";
import { Readable } from "stream";
import { get } from "@vercel/blob";
import { ensureAppReady } from "@/lib/bootstrap";
import { presignGet, signedGetTtlSeconds } from "@/lib/s3";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/session";
import { getImageFile, getVideoFile } from "@/lib/services/media";
import { getTechniqueRow } from "@/lib/services/techniques";
import { fileInfo } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  await ensureAppReady();
  const { kind, id } = await context.params;
  const settings = getSettings();
  const user = await getCurrentUser();
  if (!user && settings.browsePolicy !== "public") return new Response("Sign in required", { status: 401 });
  const record = kind === "videos" ? getVideoFile(id) : kind === "images" ? getImageFile(id) : undefined;
  if (!record || !["local", "blob", "s3"].includes(record.storage_provider)) {
    return new Response("File unavailable", { status: 404 });
  }
  const technique = getTechniqueRow(record.technique_id);
  const canSeeDraft = Boolean(user && user.role !== "viewer");
  if (!technique || (technique.status === "draft" && !canSeeDraft)) return new Response("File unavailable", { status: 404 });
  if (record.storage_provider === "s3") return redirectToBucket(record.storage_key, record.mime_type);
  if (record.storage_provider === "blob") return streamBlob(request, record.storage_key, record.mime_type, record.file_size);
  const info = fileInfo(record.storage_key);
  if (!info) return new Response("The file is missing from storage.", { status: 404 });
  const range = request.headers.get("range");
  if (range && kind === "videos") {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (!match) return new Response(null, { status: 416 });
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : Math.min(start + 1024 * 1024 - 1, info.size - 1);
    if (start >= info.size || end < start) return new Response(null, { status: 416 });
    const stream = fs.createReadStream(info.full, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 206,
      headers: {
        "Content-Type": record.mime_type,
        "Content-Range": `bytes ${start}-${end}/${info.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": String(end - start + 1),
        "Cache-Control": "private, max-age=3600",
      },
    });
  }
  const stream = fs.createReadStream(info.full);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Type": record.mime_type,
      "Content-Length": String(info.size),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=3600",
    },
  });
}

// The file never passes through this function: the browser follows a short-lived
// signed link to the bucket, which answers Range requests for seeking itself.
async function redirectToBucket(key: string, mime: string) {
  try {
    const ttl = signedGetTtlSeconds();
    const url = await presignGet(key, { contentType: mime, expiresIn: ttl });
    return new Response(null, {
      status: 302,
      headers: {
        Location: url,
        // Let the browser reuse the redirect briefly, well inside the link's lifetime.
        "Cache-Control": `private, max-age=${Math.min(300, Math.floor(ttl / 4))}`,
      },
    });
  } catch (error) {
    console.error(JSON.stringify({ level: "error", msg: error instanceof Error ? error.message : "s3 sign failed" }));
    return new Response("File unavailable", { status: 503 });
  }
}

async function streamBlob(request: Request, key: string, mime: string, fallbackSize: number) {
  const range = request.headers.get("range");
  try {
    const result = await get(key, {
      access: "private",
      useCache: true,
      headers: range ? { Range: range } : undefined,
    });
    if (!result?.stream) return new Response("The file is missing from storage.", { status: 404 });
    const contentRange = result.headers.get("content-range");
    const headers = new Headers();
    headers.set("Content-Type", mime);
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "private, max-age=3600");
    const length = result.blob.size || (contentRange ? 0 : fallbackSize);
    if (length) headers.set("Content-Length", String(length));
    if (contentRange) headers.set("Content-Range", contentRange);
    return new Response(result.stream, { status: contentRange ? 206 : 200, headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("416")) return new Response(null, { status: 416 });
    console.error(JSON.stringify({ level: "error", msg: message || "blob read failed" }));
    return new Response("The file is missing from storage.", { status: 404 });
  }
}
