import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  NotFound,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

// S3-compatible media storage. Written for Cloudflare R2, but any S3 API works.
// Browsers upload and play files straight from the bucket with short-lived
// signed URLs, so video bytes never pass through this server.

export const S3_REQUIRED_ENV = [
  "MEDIA_STORAGE_BUCKET",
  "MEDIA_STORAGE_ENDPOINT",
  "MEDIA_STORAGE_ACCESS_KEY_ID",
  "MEDIA_STORAGE_SECRET_ACCESS_KEY",
] as const;

const DEFAULT_GET_TTL = 3600;
const DEFAULT_PUT_TTL = 900;

type Config = {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
};

const globalState = globalThis as typeof globalThis & { __bjjS3?: { key: string; client: S3Client } };

export function missingS3Env() {
  return S3_REQUIRED_ENV.filter((key) => !process.env[key]?.trim());
}

export function s3Configured() {
  return missingS3Env().length === 0;
}

function config(): Config {
  const missing = missingS3Env();
  if (missing.length) throw new Error(`S3 storage is not configured: ${missing.join(", ")} is not set.`);
  return {
    bucket: process.env.MEDIA_STORAGE_BUCKET!.trim(),
    endpoint: process.env.MEDIA_STORAGE_ENDPOINT!.trim(),
    region: process.env.MEDIA_STORAGE_REGION?.trim() || "auto",
    accessKeyId: process.env.MEDIA_STORAGE_ACCESS_KEY_ID!.trim(),
    secretAccessKey: process.env.MEDIA_STORAGE_SECRET_ACCESS_KEY!.trim(),
    forcePathStyle: process.env.MEDIA_STORAGE_FORCE_PATH_STYLE !== "false",
  };
}

function client() {
  const cfg = config();
  const cacheKey = [cfg.endpoint, cfg.region, cfg.accessKeyId, cfg.forcePathStyle].join("|");
  if (globalState.__bjjS3?.key === cacheKey) return { cfg, s3: globalState.__bjjS3.client };
  const s3 = new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint,
    forcePathStyle: cfg.forcePathStyle,
    credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
    // R2 and browser PUTs do not want the SDK's default CRC32 checksum headers on presigned URLs.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  globalState.__bjjS3 = { key: cacheKey, client: s3 };
  return { cfg, s3 };
}

function ttl(name: string, fallback: number) {
  const value = Number(process.env[name]);
  if (!Number.isFinite(value) || value < 60) return fallback;
  return Math.min(Math.floor(value), 7 * 24 * 3600);
}

export function signedGetTtlSeconds() {
  return ttl("MEDIA_SIGNED_URL_TTL_SECONDS", DEFAULT_GET_TTL);
}

export async function presignGet(key: string, options: { contentType?: string; expiresIn?: number } = {}) {
  const { cfg, s3 } = client();
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
      ResponseContentType: options.contentType || undefined,
    }),
    { expiresIn: options.expiresIn ?? signedGetTtlSeconds() },
  );
}

export async function presignPut(key: string, contentType: string, expiresIn = DEFAULT_PUT_TTL) {
  const { cfg, s3 } = client();
  const url = await getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: cfg.bucket, Key: key, ContentType: contentType }),
    { expiresIn, signableHeaders: new Set(["content-type"]) },
  );
  return { url, headers: { "Content-Type": contentType } };
}

function isNotFound(error: unknown) {
  if (error instanceof NotFound) return true;
  if (error instanceof S3ServiceException) {
    return error.$metadata?.httpStatusCode === 404 || error.name === "NoSuchKey" || error.name === "NotFound";
  }
  return false;
}

/** Size in bytes, or null when the object does not exist. */
export async function headObject(key: string) {
  const { cfg, s3 } = client();
  try {
    const result = await s3.send(new HeadObjectCommand({ Bucket: cfg.bucket, Key: key }));
    return { size: Number(result.ContentLength ?? 0), contentType: result.ContentType || "" };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

/** The first bytes of an object, for content sniffing. */
export async function readObjectStart(key: string, bytes = 32) {
  const { cfg, s3 } = client();
  try {
    const result = await s3.send(new GetObjectCommand({ Bucket: cfg.bucket, Key: key, Range: `bytes=0-${bytes - 1}` }));
    if (!result.Body) return null;
    const data = await result.Body.transformToByteArray();
    return Buffer.from(data).subarray(0, bytes);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function putObject(key: string, body: Buffer, contentType?: string) {
  const { cfg, s3 } = client();
  await s3.send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
      Body: body,
      ContentLength: body.length,
      ContentType: contentType || undefined,
    }),
  );
}

/** Deleting a missing object is not an error. */
export async function deleteObject(key: string) {
  const { cfg, s3 } = client();
  try {
    await s3.send(new DeleteObjectCommand({ Bucket: cfg.bucket, Key: key }));
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }
}
