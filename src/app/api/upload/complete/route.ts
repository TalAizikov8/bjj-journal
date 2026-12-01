import { BlobNotFoundError, del, get as getBlob, head } from "@vercel/blob";
import { NextResponse } from "next/server";
import { ensureAppReady } from "@/lib/bootstrap";
import { get as dbGet } from "@/lib/db";
import { PermissionError, ValidationError } from "@/lib/errors";
import { detectMedia } from "@/lib/media-sniff";
import { persistJournal } from "@/lib/remote-journal";
import { imageByteLimit, videoByteLimit } from "@/lib/settings";
import { getCurrentUser } from "@/lib/session";
import { deleteObject, headObject, readObjectStart } from "@/lib/s3";
import { addImage, addVideo } from "@/lib/services/media";
import { assertBlobMediaKey, storageProvider, StorageError } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await ensureAppReady();
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Sign in to upload." }, { status: 401 });
    if (user.role === "viewer") return NextResponse.json({ error: "Viewers cannot upload." }, { status: 403 });
    const body = (await request.json()) as {
      pathname?: string;
      provider?: string;
      techniqueId?: string;
      kind?: string;
      filename?: string;
      title?: string;
      videoType?: string;
      alt?: string;
      stepId?: string;
      videoStill?: string;
      coverMode?: string;
    };
    const techniqueId = String(body.techniqueId || "");
    if (!/^[\w-]+$/.test(techniqueId)) {
      return NextResponse.json({ error: "Choose a technique first." }, { status: 400 });
    }
    // Files sent straight to S3/R2 say so. Everything else is the original Vercel Blob flow.
    const provider: Remote = body.provider === "s3" ? "s3" : "blob";
    if (provider === "s3" && storageProvider() !== "s3") {
      return NextResponse.json({ error: "Direct bucket uploads are not turned on for this server." }, { status: 400 });
    }
    let pathname = "";
    try {
      pathname = assertBlobMediaKey(String(body.pathname || ""));
    } catch (error) {
      const message = error instanceof Error ? error.message : "That file reference is not valid.";
      return NextResponse.json({ error: message }, { status: 400 });
    }
    const kind = body.kind === "video" || pathname.startsWith("videos/") ? "video" : "image";
    if (body.kind === "video" && !pathname.startsWith("videos/")) {
      return NextResponse.json({ error: "Choose a video file for the demonstration." }, { status: 400 });
    }
    if (body.kind === "image" && !pathname.startsWith("images/")) {
      return NextResponse.json({ error: "Choose an image file." }, { status: 400 });
    }
    const existing = existingMedia(pathname, kind);
    if (existing) return NextResponse.json({ id: existing });
    if (provider === "s3" && !pathname.startsWith(`${kind === "video" ? "videos" : "images"}/${techniqueId}/`)) {
      return NextResponse.json({ error: "That file reference is not valid." }, { status: 400 });
    }
    const size = await remoteSize(provider, pathname);
    const limit = kind === "video" ? videoByteLimit() : imageByteLimit();
    if (size > limit) {
      await removeRemote(provider, pathname);
      return NextResponse.json({ error: `That file is larger than the ${Math.round(limit / (1024 * 1024))} MB limit.` }, { status: 400 });
    }
    const header = provider === "s3" ? await readObjectStart(pathname, 32) : await sniffHeader(pathname);
    const detected = header ? detectMedia(header) : null;
    if (!detected || (kind === "video" && detected.kind !== "video") || (kind !== "video" && detected.kind !== "image")) {
      await removeRemote(provider, pathname);
      return NextResponse.json({ error: "That file is not a recognised MP4, WebM, JPEG, PNG, WebP or GIF." }, { status: 400 });
    }
    const filename = String(body.filename || "upload").slice(0, 180);
    const saved = { key: pathname, provider, size };
    const id = detected.kind === "video"
      ? addVideo(user, {
          techniqueId,
          title: body.title || filename,
          videoType: body.videoType || "main",
          originalFilename: filename,
          savedFile: saved,
          detected,
        })
      : addImage(user, {
          techniqueId,
          stepId: body.stepId || null,
          altText: body.alt || filename,
          originalFilename: filename,
          savedFile: saved,
          detected,
          mediaType: body.videoStill === "1" ? "video_still" : "image",
          makeCover: body.videoStill === "1" ? body.coverMode !== "if-empty" : !body.stepId,
          coverIfEmpty: body.videoStill === "1" && body.coverMode === "if-empty",
        });
    return NextResponse.json({ id });
  } catch (error) {
    const message = error instanceof ValidationError || error instanceof PermissionError || error instanceof StorageError
      ? error.message
      : "The upload could not be stored.";
    console.error(JSON.stringify({ level: "error", msg: error instanceof Error ? error.message : "upload complete failed" }));
    return NextResponse.json({ error: message }, { status: 400 });
  } finally {
    await persistJournal();
  }
}

function existingMedia(pathname: string, kind: "video" | "image") {
  if (kind === "video") {
    return dbGet<{ id: string }>("SELECT id FROM technique_videos WHERE storage_key = ?", [pathname])?.id;
  }
  return dbGet<{ id: string }>("SELECT id FROM technique_media WHERE storage_key = ?", [pathname])?.id;
}

type Remote = "blob" | "s3";

async function removeRemote(provider: Remote, pathname: string) {
  if (provider === "s3") await deleteObject(pathname).catch(() => undefined);
  else await del(pathname).catch(() => undefined);
}

async function remoteSize(provider: Remote, pathname: string) {
  if (provider === "blob") return blobSize(pathname);
  let info = await headObject(pathname);
  if (!info) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    info = await headObject(pathname);
  }
  if (!info) throw new StorageError("The upload did not reach storage. Try again.");
  return info.size;
}

async function blobSize(pathname: string) {
  try {
    return (await head(pathname)).size;
  } catch (error) {
    if (!(error instanceof BlobNotFoundError)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 400));
    return (await head(pathname)).size;
  }
}

async function sniffHeader(pathname: string) {
  const result = await getBlob(pathname, {
    access: "private",
    useCache: false,
    headers: { Range: "bytes=0-31" },
  });
  if (!result?.stream) return null;
  const reader = result.stream.getReader();
  const chunks: Buffer[] = [];
  let got = 0;
  try {
    while (got < 32) {
      const step = await reader.read();
      if (step.done) break;
      chunks.push(Buffer.from(step.value));
      got += step.value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return Buffer.concat(chunks).subarray(0, 32);
}
