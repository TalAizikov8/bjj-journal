import { NextResponse } from "next/server";
import { ensureAppReady } from "@/lib/bootstrap";
import { presignPut } from "@/lib/s3";
import { imageByteLimit, videoByteLimit } from "@/lib/settings";
import { getCurrentUser } from "@/lib/session";
import { assertStorageReady, newDirectKey, storageProvider, StorageError } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VIDEO_TYPES = ["video/mp4", "video/webm"];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// Hands the browser a short-lived signed PUT URL so the file goes straight to the
// bucket. The upload is checked (size and file contents) in /api/upload/complete.
export async function POST(request: Request) {
  try {
    await ensureAppReady();
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sign in to upload." }, { status: 401 });
    if (user.role === "viewer") return NextResponse.json({ error: "Viewers cannot upload." }, { status: 403 });
    if (storageProvider() !== "s3") {
      return NextResponse.json({ error: "Direct bucket uploads are not turned on for this server." }, { status: 400 });
    }
    assertStorageReady();
    const body = (await request.json().catch(() => ({}))) as {
      techniqueId?: string;
      kind?: string;
      filename?: string;
      contentType?: string;
      size?: number;
    };
    const techniqueId = String(body.techniqueId || "");
    if (!/^[\w-]+$/.test(techniqueId)) return NextResponse.json({ error: "Choose a technique first." }, { status: 400 });
    const video = body.kind === "video";
    if (!video && body.kind !== "image") return NextResponse.json({ error: "Choose a video or an image." }, { status: 400 });
    const allowed = video ? VIDEO_TYPES : IMAGE_TYPES;
    const contentType = String(body.contentType || "").toLowerCase();
    if (!allowed.includes(contentType)) {
      return NextResponse.json({ error: video ? "Choose an MP4 or WebM video." : "Choose a JPEG, PNG, WebP or GIF image." }, { status: 400 });
    }
    const limit = video ? videoByteLimit() : imageByteLimit();
    const size = Number(body.size || 0);
    if (!Number.isFinite(size) || size <= 0) return NextResponse.json({ error: "That file was empty." }, { status: 400 });
    if (size > limit) {
      return NextResponse.json({ error: `That file is larger than the ${Math.round(limit / (1024 * 1024))} MB limit.` }, { status: 400 });
    }
    const key = newDirectKey(video ? "videos" : "images", techniqueId, String(body.filename || "upload"));
    const signed = await presignPut(key, contentType);
    return NextResponse.json({ key, url: signed.url, headers: signed.headers });
  } catch (error) {
    const message = error instanceof StorageError ? error.message : "The upload could not start.";
    console.error(JSON.stringify({ level: "error", msg: error instanceof Error ? error.message : "s3 presign failed" }));
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
