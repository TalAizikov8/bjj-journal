import fs from "fs";
import os from "os";
import path from "path";
import { Readable } from "stream";
import Busboy from "busboy";
import { NextResponse } from "next/server";
import { ensureAppReady } from "@/lib/bootstrap";
import { detectMedia } from "@/lib/media-sniff";
import { imageByteLimit, videoByteLimit } from "@/lib/settings";
import { getCurrentUser } from "@/lib/session";
import { addImage, addVideo } from "@/lib/services/media";
import { persistJournal } from "@/lib/remote-journal";
import { saveLocalFile } from "@/lib/storage";
import { StorageError } from "@/lib/storage";
import { PermissionError, ValidationError } from "@/lib/errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  await ensureAppReady();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to upload." }, { status: 401 });
  if (user.role === "viewer") return NextResponse.json({ error: "Viewers cannot upload." }, { status: 403 });
  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data") || !request.body) {
    return NextResponse.json({ error: "Send the file as multipart form data." }, { status: 400 });
  }
  const fields: Record<string, string> = {};
  const tmp = path.join(os.tmpdir(), `bjj-upload-${crypto.randomUUID()}`);
  let header = Buffer.alloc(0);
  let filename = "upload";
  let limited = false;
  try {
    await new Promise<void>((resolve, reject) => {
      const parser = Busboy({ headers: { "content-type": contentType }, limits: { files: 1, fileSize: Math.max(videoByteLimit(), imageByteLimit()) } });
      let fileFinished = Promise.resolve();
      parser.on("field", (name, value) => {
        fields[name] = value;
      });
      parser.on("file", (_name, stream, info) => {
        filename = info.filename || "upload";
        const out = fs.createWriteStream(tmp);
        fileFinished = new Promise((resolveWrite, rejectWrite) => {
          out.on("finish", resolveWrite);
          out.on("error", rejectWrite);
        });
        stream.on("data", (chunk: Buffer) => {
          if (header.length < 32) header = Buffer.concat([header, chunk]).subarray(0, 32);
        });
        stream.on("limit", () => {
          limited = true;
        });
        stream.pipe(out);
      });
      parser.on("error", reject);
      parser.on("close", () => {
        fileFinished.then(() => resolve(), reject);
      });
      Readable.fromWeb(request.body as import("stream/web").ReadableStream).pipe(parser);
    });
    if (limited) {
      fs.rmSync(tmp, { force: true });
      return NextResponse.json({ error: "That file is larger than the upload limit." }, { status: 400 });
    }
    const detected = detectMedia(header);
    if (!detected) {
      fs.rmSync(tmp, { force: true });
      return NextResponse.json({ error: "That file is not a recognised MP4, WebM, JPEG, PNG, WebP or GIF." }, { status: 400 });
    }
    const kind = fields.kind || detected.kind;
    if (kind === "video" && detected.kind !== "video") {
      fs.rmSync(tmp, { force: true });
      return NextResponse.json({ error: "Choose a video file for the demonstration." }, { status: 400 });
    }
    if (kind !== "video" && detected.kind !== "image") {
      fs.rmSync(tmp, { force: true });
      return NextResponse.json({ error: "Choose an image file." }, { status: 400 });
    }
    if (!fields.techniqueId) {
      fs.rmSync(tmp, { force: true });
      return NextResponse.json({ error: "Choose a technique first." }, { status: 400 });
    }
    if (!fs.existsSync(tmp) || fs.statSync(tmp).size === 0) {
      fs.rmSync(tmp, { force: true });
      return NextResponse.json({ error: "That file was empty." }, { status: 400 });
    }
    const saved = await saveLocalFile(tmp, detected.extension, detected.kind === "video" ? "videos" : "images");
    fs.rmSync(tmp, { force: true });
    if (detected.kind === "video") {
      const id = addVideo(user, {
        techniqueId: fields.techniqueId,
        title: fields.title || filename,
        videoType: fields.videoType || "main",
        originalFilename: filename,
        savedFile: saved,
        detected,
      });
      return NextResponse.json({ id });
    }
    const videoStill = fields.videoStill === "1";
    const coverIfEmpty = videoStill && fields.coverMode === "if-empty";
    const id = addImage(user, {
      techniqueId: fields.techniqueId,
      stepId: fields.stepId || null,
      altText: fields.alt || filename,
      originalFilename: filename,
      savedFile: saved,
      detected,
      mediaType: videoStill ? "video_still" : "image",
      makeCover: videoStill ? !coverIfEmpty : !fields.stepId,
      coverIfEmpty,
    });
    return NextResponse.json({ id });
  } catch (error) {
    fs.rmSync(tmp, { force: true });
    const message = error instanceof ValidationError || error instanceof PermissionError || error instanceof StorageError
      ? error.message
      : "The upload could not be stored.";
    console.error(JSON.stringify({ level: "error", msg: error instanceof Error ? error.message : "upload failed" }));
    return NextResponse.json({ error: message }, { status: 400 });
  } finally {
    await persistJournal();
  }
}
