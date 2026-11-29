import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { ensureAppReady } from "@/lib/bootstrap";
import { imageByteLimit, videoByteLimit } from "@/lib/settings";
import { getCurrentUser } from "@/lib/session";
import { assertBlobMediaKey, StorageError } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VIDEO_TYPES = ["video/mp4", "video/webm", "application/octet-stream"];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/octet-stream"];

export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      request,
      body,
      onBeforeGenerateToken: async (pathname) => {
        await ensureAppReady();
        const user = await getCurrentUser();
        if (!user) throw new StorageError("Sign in to upload.");
        if (user.role === "viewer") throw new StorageError("Viewers cannot upload.");
        const key = assertBlobMediaKey(pathname);
        const video = key.startsWith("videos/");
        return {
          allowedContentTypes: video ? VIDEO_TYPES : IMAGE_TYPES,
          maximumSizeInBytes: video ? videoByteLimit() : imageByteLimit(),
          addRandomSuffix: true,
          allowOverwrite: false,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The upload could not start.";
    const status = message.includes("Sign in") ? 401 : message.includes("Viewers") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
