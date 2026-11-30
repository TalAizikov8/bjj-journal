export type DetectedMedia =
  | { kind: "video"; mime: "video/mp4" | "video/webm"; extension: "mp4" | "webm" }
  | { kind: "image"; mime: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; extension: "jpg" | "png" | "webp" | "gif" };

export function detectMedia(buffer: Buffer): DetectedMedia | null {
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    return { kind: "video", mime: "video/mp4", extension: "mp4" };
  }
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { kind: "video", mime: "video/webm", extension: "webm" };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { kind: "image", mime: "image/jpeg", extension: "jpg" };
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { kind: "image", mime: "image/png", extension: "png" };
  }
  if (buffer.length >= 6 && (buffer.subarray(0, 6).toString("ascii") === "GIF87a" || buffer.subarray(0, 6).toString("ascii") === "GIF89a")) {
    return { kind: "image", mime: "image/gif", extension: "gif" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { kind: "image", mime: "image/webp", extension: "webp" };
  }
  return null;
}

export const VIDEO_FORMAT_NOTE =
  "MP4 and WebM are both accepted. WebM uses less disk space. Other formats need to be exported to MP4 or WebM before upload. Files are checked by their contents, not just the file name.";
