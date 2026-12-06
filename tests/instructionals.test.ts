import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { get, resetDbForTests, run } from "../src/lib/db";
import { ValidationError } from "../src/lib/errors";
import { nowIso } from "../src/lib/slug";
import {
  createInstructional,
  deleteInstructional,
  instructionalBySlug,
  instructionalVideos,
  listInstructionals,
  moveInstructionalVideo,
} from "../src/lib/services/instructionals";
import { updateVideo } from "../src/lib/services/media";
import { seedTaxonomyIfEmpty } from "../src/lib/services/taxonomy";
import { createTechnique, setTechniqueStatus } from "../src/lib/services/techniques";
import { authenticate, createFirstAdmin } from "../src/lib/services/users";
import type { TechniqueInput } from "../src/lib/validators";

let file = "";

beforeEach(() => {
  file = path.join(os.tmpdir(), `bjj-test-${crypto.randomUUID()}.db`);
  resetDbForTests(file);
});

afterEach(() => {
  resetDbForTests(path.join(os.tmpdir(), `bjj-closed-${crypto.randomUUID()}.db`));
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(file + suffix, { force: true });
});

async function adminActor() {
  await createFirstAdmin({ name: "Coach", email: "coach@example.com", password: "test-password-1" });
  const actor = await authenticate("coach@example.com", "test-password-1");
  if (!actor) throw new Error("Admin login failed");
  return actor;
}

function technique(name: string): TechniqueInput {
  return {
    name,
    confirmDuplicate: false,
    alternateNames: [],
    summary: `${name} summary`,
    explanation: `Explanation for ${name}.`,
    steps: [{ text: `Step one of ${name}` }],
    keyDetails: ["Keep the structure"],
    commonMistakes: ["Rushing the finish"],
    techniqueTypes: ["submission"],
    giStatus: "both",
    difficulty: "beginner",
    status: "published",
    systemIds: ["sys_back-system_submissions"],
    primarySystemId: "sys_back-system_submissions",
    tagNames: ["connection"],
    relations: [],
  };
}

function insertVideo(id: string, techniqueId: string, title: string) {
  run(
    `INSERT INTO technique_videos (
      id, technique_id, title, description, video_type, storage_provider, storage_key, original_filename,
      mime_type, file_size, sort_order, is_primary, upload_status, timestamp_notes, created_at
    ) VALUES (?, ?, ?, '', 'main', 'local', ?, 'clip.mp4', 'video/mp4', 10, 0, 0, 'ready', '[]', ?)`,
    [id, techniqueId, title, `videos/${id}.mp4`, nowIso()],
  );
}

test("a video can be filed under the instructional it came from", async () => {
  const admin = await adminActor();
  seedTaxonomyIfEmpty();
  const saved = createTechnique(admin, technique("Knee cut"));
  insertVideo("vid_entry", saved.id, "Knee cut entry");
  insertVideo("vid_finish", saved.id, "Knee cut finish");
  const created = createInstructional(admin, { name: "Go Further Faster", instructor: "John Danaher" });
  const details = (title: string) => ({
    title,
    videoType: "main" as const,
    description: "",
    notes: [],
    isPrimary: false,
    instructionalId: created.id,
  });
  updateVideo(admin, "vid_entry", details("Knee cut entry"));
  updateVideo(admin, "vid_finish", details("Knee cut finish"));

  expect(listInstructionals(false).find((item) => item.id === created.id)?.videoCount).toBe(2);
  expect(instructionalVideos(created.id, false).map((video) => video.title)).toEqual(["Knee cut entry", "Knee cut finish"]);
  moveInstructionalVideo(admin, "vid_finish", -1);
  expect(instructionalVideos(created.id, false).map((video) => video.title)).toEqual(["Knee cut finish", "Knee cut entry"]);

  setTechniqueStatus(admin, saved.id, "draft");
  expect(instructionalVideos(created.id, true)).toEqual([]);
  expect(listInstructionals(true).some((item) => item.id === created.id)).toBe(false);

  deleteInstructional(admin, created.id);
  expect(instructionalBySlug(created.slug)).toBeUndefined();
  expect(get<{ instructional_id: string | null }>("SELECT instructional_id FROM technique_videos WHERE id = ?", ["vid_entry"])?.instructional_id).toBeNull();
});

test("an instructional needs a name", async () => {
  const admin = await adminActor();
  expect(() => createInstructional(admin, { name: "   " })).toThrow(ValidationError);
});
