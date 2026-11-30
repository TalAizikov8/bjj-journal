import { all, get, run, tx } from "./db";
import { nowIso } from "./slug";
import type { GiStatus, LabeledValue, PublicSettings, SortKey, TechniqueStatus, ClassStatus } from "./types";

type SettingType = "string" | "number" | "boolean" | "json";

const DEFAULT_CLASS_TYPES: LabeledValue[] = [
  { value: "gi", label: "Gi" },
  { value: "nogi", label: "No-Gi" },
  { value: "wrestling", label: "Wrestling" },
  { value: "open-mat", label: "Open Mat" },
  { value: "competition", label: "Competition" },
  { value: "fundamentals", label: "Fundamentals" },
  { value: "advanced", label: "Advanced" },
  { value: "other", label: "Other" },
];

const DEFAULT_TECHNIQUE_TYPES: LabeledValue[] = [
  { value: "submission", label: "Submission" },
  { value: "sweep", label: "Sweep" },
  { value: "pass", label: "Pass" },
  { value: "escape", label: "Escape" },
  { value: "takedown", label: "Takedown" },
  { value: "control", label: "Control" },
  { value: "transition", label: "Transition" },
  { value: "reversal", label: "Reversal" },
  { value: "entry", label: "Entry" },
  { value: "defence", label: "Defence" },
  { value: "other", label: "Other" },
];

const DEFAULT_DIFFICULTIES: LabeledValue[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
  { value: "expert", label: "Expert" },
  { value: "unspecified", label: "Unspecified" },
];

const DEFAULT_GI: LabeledValue[] = [
  { value: "gi", label: "Gi" },
  { value: "nogi", label: "No-Gi" },
  { value: "both", label: "Both" },
];

export function defaultSettings(): PublicSettings {
  const envVideo = positiveInt(process.env.MAX_VIDEO_UPLOAD_MB, 500);
  const envImage = positiveInt(process.env.MAX_IMAGE_UPLOAD_MB, 20);
  return {
    siteName: "BJJ Journal",
    tagline: "One library for every class you teach.",
    description: "A teaching journal for Brazilian jiu-jitsu. Record the class, keep each technique once, and find the video again later.",
    timezone: process.env.APP_TIMEZONE || "America/Toronto",
    dateFormat: "dmy",
    weekStartsOn: "monday",
    theme: "dark",
    accent: "gold",
    density: "comfortable",
    defaultLanding: "dashboard",
    browsePolicy: "private",
    defaultClassStatus: "completed",
    defaultClassType: "gi",
    defaultDurationMinutes: 60,
    defaultInstructorId: "",
    defaultTechniqueStatus: "draft",
    defaultDifficulty: "unspecified",
    defaultGiStatus: "both",
    defaultSort: "recent",
    draftsInSearch: true,
    maxVideoUploadMb: envVideo,
    maxImageUploadMb: envImage,
    videoVisibility: "private",
    uploadHelp: "MP4 and WebM both work. WebM takes less space on the server. Film the detail you will want to see again in six months.",
    classTypes: DEFAULT_CLASS_TYPES,
    techniqueTypes: DEFAULT_TECHNIQUE_TYPES,
    difficulties: DEFAULT_DIFFICULTIES,
    giOptions: DEFAULT_GI,
  };
}

const NUMBER_KEYS = new Set<keyof PublicSettings>(["defaultDurationMinutes", "maxVideoUploadMb", "maxImageUploadMb"]);
const BOOLEAN_KEYS = new Set<keyof PublicSettings>(["draftsInSearch"]);
const JSON_KEYS = new Set<keyof PublicSettings>(["classTypes", "techniqueTypes", "difficulties", "giOptions"]);

function positiveInt(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseStored(key: keyof PublicSettings, value: string, type: string): unknown {
  if (type === "number") return Number(value);
  if (type === "boolean") return value === "true";
  if (type === "json") return JSON.parse(value) as unknown;
  return value;
}

export function getSettings(): PublicSettings {
  const defaults = defaultSettings();
  const rows = all<{ key: string; value: string; type: string }>("SELECT key, value, type FROM app_settings");
  const next = { ...defaults };
  for (const row of rows) {
    if (!(row.key in defaults)) continue;
    const key = row.key as keyof PublicSettings;
    try {
      (next as Record<string, unknown>)[key] = parseStored(key, row.value, row.type);
    } catch {
      // Keep the default when a stored value is unreadable.
    }
  }
  const videoCap = positiveInt(process.env.MAX_VIDEO_UPLOAD_MB, 500);
  const imageCap = positiveInt(process.env.MAX_IMAGE_UPLOAD_MB, 20);
  next.maxVideoUploadMb = Math.min(Math.max(1, Number(next.maxVideoUploadMb) || videoCap), videoCap);
  next.maxImageUploadMb = Math.min(Math.max(1, Number(next.maxImageUploadMb) || imageCap), imageCap);
  return next;
}

function settingType(key: keyof PublicSettings): SettingType {
  if (NUMBER_KEYS.has(key)) return "number";
  if (BOOLEAN_KEYS.has(key)) return "boolean";
  if (JSON_KEYS.has(key)) return "json";
  return "string";
}

function serialize(key: keyof PublicSettings, value: unknown) {
  const type = settingType(key);
  if (type === "json") return JSON.stringify(value);
  if (type === "boolean") return value ? "true" : "false";
  return String(value ?? "");
}

export function saveSettings(patch: Partial<PublicSettings>, actorId: string | null) {
  const current = getSettings();
  const next = { ...current, ...patch };
  const videoCap = positiveInt(process.env.MAX_VIDEO_UPLOAD_MB, 500);
  const imageCap = positiveInt(process.env.MAX_IMAGE_UPLOAD_MB, 20);
  next.maxVideoUploadMb = Math.min(Math.max(1, Number(next.maxVideoUploadMb) || 1), videoCap);
  next.maxImageUploadMb = Math.min(Math.max(1, Number(next.maxImageUploadMb) || 1), imageCap);
  const stamp = nowIso();
  tx(() => {
    for (const key of Object.keys(patch) as (keyof PublicSettings)[]) {
      run(
        `INSERT INTO app_settings (key, value, type, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, type = excluded.type, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
        [key, serialize(key, next[key]), settingType(key), actorId, stamp],
      );
    }
  });
  return getSettings();
}

export function labelFor(list: LabeledValue[], value: string) {
  return list.find((item) => item.value === value)?.label ?? value;
}

export function preference(userId: string, key: string) {
  return get<{ value: string }>("SELECT value FROM user_preferences WHERE user_id = ? AND key = ?", [userId, key])?.value;
}

export function setPreference(userId: string, key: string, value: string) {
  run(
    `INSERT INTO user_preferences (user_id, key, value) VALUES (?, ?, ?)
     ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value`,
    [userId, key, value],
  );
}

export function hasSeedRun(key: string) {
  return Boolean(get("SELECT key FROM seed_runs WHERE key = ?", [key]));
}

export function markSeedRun(key: string) {
  run("INSERT INTO seed_runs (key, applied_at) VALUES (?, ?) ON CONFLICT(key) DO NOTHING", [key, nowIso()]);
}

export function storageStatus() {
  const provider = process.env.MEDIA_STORAGE_PROVIDER || "local";
  if (provider === "blob") {
    return {
      provider: "blob" as const,
      ready: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      detail: "Files are stored in the private Vercel Blob store shared by the live site. The free allowance is 1 GB for the journal and the videos together.",
    };
  }
  if (provider === "local") {
    return {
      provider: "local" as const,
      ready: true,
      detail: "Files are stored on this server's disk. Back up the uploads folder with the database.",
    };
  }
  if (provider === "s3") {
    const missing = [
      "MEDIA_STORAGE_BUCKET",
      "MEDIA_STORAGE_REGION",
      "MEDIA_STORAGE_ACCESS_KEY_ID",
      "MEDIA_STORAGE_SECRET_ACCESS_KEY",
    ].filter((key) => !process.env[key]);
    return {
      provider: "s3" as const,
      ready: false,
      detail: missing.length
        ? `S3 is selected, but ${missing.join(", ")} is not set. Uploads are refused rather than saved on local disk.`
        : "S3 credentials are present, but this build does not upload to S3 yet. Uploads are refused. See SETUP.md.",
    };
  }
  return {
    provider,
    ready: false,
    detail: `Unknown storage provider "${provider}". Uploads are refused.`,
  };
}

export function videoByteLimit() {
  return getSettings().maxVideoUploadMb * 1024 * 1024;
}

export function imageByteLimit() {
  return getSettings().maxImageUploadMb * 1024 * 1024;
}

export function assertKnownDifficulty(value: string) {
  return getSettings().difficulties.some((item) => item.value === value);
}

export function assertKnownClassType(value: string) {
  return getSettings().classTypes.some((item) => item.value === value);
}

export function knownTechniqueTypes(values: string[]) {
  const allowed = new Set(getSettings().techniqueTypes.map((item) => item.value));
  return values.every((value) => allowed.has(value));
}

export type { ClassStatus, GiStatus, SortKey, TechniqueStatus };
