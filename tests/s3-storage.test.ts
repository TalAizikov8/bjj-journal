import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { get, resetDbForTests } from "../src/lib/db";
import { missingS3Env, presignGet, presignPut, s3Configured } from "../src/lib/s3";
import { storageStatus } from "../src/lib/settings";
import { assertStorageReady, directUploads, newDirectKey, queueDeletion, StorageError } from "../src/lib/storage";

const S3_ENV = {
  MEDIA_STORAGE_PROVIDER: "s3",
  MEDIA_STORAGE_BUCKET: "bjj-media",
  MEDIA_STORAGE_ENDPOINT: "https://example-account.r2.cloudflarestorage.com",
  MEDIA_STORAGE_ACCESS_KEY_ID: "test-access-key",
  MEDIA_STORAGE_SECRET_ACCESS_KEY: "test-secret-key",
};

let file = "";
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of [...Object.keys(S3_ENV), "MEDIA_STORAGE_REGION", "MEDIA_SIGNED_URL_TTL_SECONDS"]) saved[key] = process.env[key];
  file = path.join(os.tmpdir(), `bjj-s3-${crypto.randomUUID()}.db`);
  resetDbForTests(file);
});

afterEach(() => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  resetDbForTests(path.join(os.tmpdir(), `bjj-closed-${crypto.randomUUID()}.db`));
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(file + suffix, { force: true });
});

function useS3() {
  Object.assign(process.env, S3_ENV);
}

test("s3 is refused until every bucket variable is set", () => {
  process.env.MEDIA_STORAGE_PROVIDER = "s3";
  for (const key of Object.keys(S3_ENV)) if (key !== "MEDIA_STORAGE_PROVIDER") delete process.env[key];
  expect(s3Configured()).toBe(false);
  expect(missingS3Env()).toContain("MEDIA_STORAGE_BUCKET");
  expect(() => assertStorageReady()).toThrow(StorageError);
  expect(storageStatus().ready).toBe(false);
});

test("s3 is ready with R2 settings, and the browser uploads straight to the bucket", () => {
  useS3();
  expect(() => assertStorageReady()).not.toThrow();
  expect(storageStatus()).toMatchObject({ provider: "s3", ready: true });
  expect(directUploads()).toBe("s3");
});

test("signed GET links point at the bucket key and expire", async () => {
  useS3();
  process.env.MEDIA_SIGNED_URL_TTL_SECONDS = "600";
  const url = new URL(await presignGet("videos/tech_1/clip.webm", { contentType: "video/webm" }));
  expect(url.origin).toBe("https://example-account.r2.cloudflarestorage.com");
  expect(url.pathname).toBe("/bjj-media/videos/tech_1/clip.webm");
  expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
  expect(url.searchParams.get("X-Amz-Credential")).toContain("/auto/s3/aws4_request");
  expect(url.searchParams.get("response-content-type")).toBe("video/webm");
  expect(url.searchParams.has("x-amz-checksum-crc32")).toBe(false);
});

test("signed PUT links sign the content type and carry no checksum requirement", async () => {
  useS3();
  const signed = await presignPut("images/tech_1/still.jpg", "image/jpeg");
  const url = new URL(signed.url);
  expect(signed.headers["Content-Type"]).toBe("image/jpeg");
  expect(url.searchParams.get("X-Amz-SignedHeaders")).toContain("content-type");
  expect(url.searchParams.get("X-Amz-SignedHeaders")).not.toContain("checksum");
  expect([...url.searchParams.keys()].some((key) => key.toLowerCase().includes("checksum"))).toBe(false);
});

test("direct upload keys stay inside the technique folder", () => {
  const key = newDirectKey("videos", "tech_abc", "../../My clip (final).webm");
  expect(key.startsWith("videos/tech_abc/")).toBe(true);
  expect(key).not.toContain("..");
  expect(key.endsWith("-My-clip-final-.webm")).toBe(true);
});

test("s3 deletions wait in the queue for the network flush", () => {
  queueDeletion("s3", "videos/tech_1/clip.webm", null);
  const row = get<{ status: string }>("SELECT status FROM media_deletions WHERE storage_key = ?", ["videos/tech_1/clip.webm"]);
  expect(row?.status).toBe("pending");
});
