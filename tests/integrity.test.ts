import fs from "fs";
import os from "os";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, test } from "vitest";
import { resetDbForTests } from "../src/lib/db";
import { PermissionError, ValidationError } from "../src/lib/errors";
import { get, run } from "../src/lib/db";
import { getSettings } from "../src/lib/settings";
import { detectMedia } from "../src/lib/media-sniff";
import { addImage, listImages } from "../src/lib/services/media";
import { searchTechniques } from "../src/lib/services/catalogue";
import {
  addTechniquesToClass,
  classTechniques,
  createClass,
  deleteClass,
  getClass,
  removeTechniqueFromClass,
  reorderClassTechniques,
  techniquesForSystemClass,
  techniquesFromClass,
} from "../src/lib/services/classes";
import { createSystem, seedTaxonomyIfEmpty, systemParentChoices, systemTechniqueCount, updateSystem } from "../src/lib/services/taxonomy";
import {
  createTechnique,
  permanentlyDeleteTechnique,
  requireVisibleTechnique,
  setTechniqueStatus,
  teachingHistory,
  techniqueCount,
  updateTechnique,
} from "../src/lib/services/techniques";
import { authenticate, createFirstAdmin, createUser } from "../src/lib/services/users";
import type { Actor } from "../src/lib/types";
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

function technique(name: string, overrides: Partial<TechniqueInput> = {}): TechniqueInput {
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
    ...overrides,
  };
}

test("taxonomy seed, technique identity, and class links stay relational", async () => {
  const admin = await adminActor();
  expect(seedTaxonomyIfEmpty()).toBe(true);
  expect(seedTaxonomyIfEmpty()).toBe(false);
  expect(get<{ parent_id: string }>("SELECT parent_id FROM systems WHERE id = ?", ["sys_guard-system_closed-guard"])?.parent_id).toBe("sys_guard-system");

  const first = createTechnique(admin, technique("Rear Naked Choke", { alternateNames: ["RNC"] }));
  const second = createTechnique(admin, technique("Seatbelt Control", { techniqueTypes: ["control"], summary: "Chest to back, seatbelt grip." }));
  expect(techniqueCount(false)).toBe(2);

  const monday = createClass(admin, {
    title: "Back attacks",
    classDate: "2026-11-02",
    startTime: "18:30",
    endTime: "19:30",
    classType: "gi",
    status: "completed",
    description: "Finishes from the back.",
    objectives: "Connect before choking.",
    notes: "Private note",
    warmupNotes: "",
    reflections: "",
    instructors: [{ userId: admin.id, label: admin.name }],
    techniques: [
      { techniqueId: second.id, notes: "Emphasise the seatbelt." },
      { techniqueId: first.id, notes: "" },
    ],
  });
  const thursday = createClass(admin, {
    title: "Retention",
    classDate: "2026-11-05",
    classType: "nogi",
    status: "completed",
    description: "",
    objectives: "",
    notes: "",
    warmupNotes: "",
    reflections: "",
    instructors: [],
    techniques: [{ techniqueId: first.id, notes: "Same choke, different day." }],
  });

  expect(techniqueCount(false)).toBe(2);
  expect(getClass(monday)?.classDate).toBe("2026-11-02");
  expect(classTechniques(monday, admin).map((item) => item.name)).toEqual(["Seatbelt Control", "Rear Naked Choke"]);
  expect(classTechniques(thursday, admin)).toHaveLength(1);

  updateTechnique(admin, first.id, technique("Rear Naked Choke", { summary: "Updated finish detail." }));
  expect(classTechniques(monday, admin)[1]?.summary).toBe("Updated finish detail.");
  expect(classTechniques(thursday, admin)[0]?.summary).toBe("Updated finish detail.");

  removeTechniqueFromClass(admin, monday, first.id);
  expect(classTechniques(monday, admin).map((item) => item.techniqueId)).toEqual([second.id]);
  expect(getClass(thursday) && classTechniques(thursday, admin)).toHaveLength(1);
  expect(requireVisibleTechnique(null, first.slug).technique.name).toBe("Rear Naked Choke");

  const history = teachingHistory(first.id, admin).map((row) => row.class_date);
  expect(history).toEqual(["2026-11-05"]);

  reorderClassTechniques(admin, thursday, [first.id]);
  expect(classTechniques(thursday, admin)[0]?.techniqueId).toBe(first.id);

  const both = addTechniquesToClass(admin, thursday, [second.id, first.id]);
  expect(both.added).toEqual([second.id]);
  expect(both.skipped).toEqual([first.id]);
  reorderClassTechniques(admin, thursday, [second.id, first.id]);
  expect(classTechniques(thursday, admin).map((item) => item.techniqueId)).toEqual([second.id, first.id]);

  deleteClass(admin, monday);
  expect(getClass(monday)).toBeUndefined();
  expect(requireVisibleTechnique(admin, second.slug).technique.id).toBe(second.id);
});

test("filters intersect, multiple systems stay on one record, and permissions hold", async () => {
  const admin = await adminActor();
  seedTaxonomyIfEmpty();
  const viewer = await createUser(admin, {
    name: "Visitor",
    email: "visitor@example.com",
    password: "test-password-1",
    role: "viewer",
  });
  const viewerActor = (await authenticate("visitor@example.com", "test-password-1")) as Actor;
  expect(viewer).toBeTruthy();

  const choke = createTechnique(admin, technique("Rear Naked Choke"));
  createTechnique(
    admin,
    technique("Knee Cut Pass", {
      techniqueTypes: ["pass"],
      giStatus: "gi",
      difficulty: "intermediate",
      systemIds: ["sys_half-guard_passing"],
      primarySystemId: "sys_half-guard_passing",
      summary: "Knee slice through half guard.",
      steps: [{ text: "Free the knee line" }],
    }),
  );
  updateTechnique(
    admin,
    choke.id,
    technique("Rear Naked Choke", {
      systemIds: ["sys_back-system_submissions", "sys_transitions"],
      primarySystemId: "sys_back-system_submissions",
    }),
  );

  const backAndGi = searchTechniques(viewerActor, {
    systemIds: ["sys_back-system"],
    gi: ["gi"],
    types: ["submission"],
  });
  expect(backAndGi.items.map((item) => item.name)).toEqual(["Rear Naked Choke"]);

  const passes = searchTechniques(viewerActor, { types: ["pass"], gi: ["nogi"] });
  expect(passes.total).toBe(0);

  const transition = searchTechniques(admin, { systemIds: ["sys_transitions"] });
  expect(transition.items.map((item) => item.id)).toEqual([choke.id]);
  expect(techniqueCount(true)).toBe(2);

  expect(() => createTechnique(viewerActor, technique("Should fail"))).toThrow(PermissionError);
  expect(() => createTechnique(admin, technique("Rear Naked Choke"))).toThrow(ValidationError);
  const variant = createTechnique(admin, technique("Rear Naked Choke", { confirmDuplicate: true, summary: "A named variant." }));
  expect(variant.id).not.toBe(choke.id);

  expect(() =>
    updateTechnique(
      admin,
      choke.id,
      technique("Rear Naked Choke", {
        confirmDuplicate: true,
        relations: [{ targetId: choke.id, type: "related", notes: "" }],
      }),
    ),
  ).toThrow(/cannot be related to itself/);

  setTechniqueStatus(admin, variant.id, "archived");
  expect(searchTechniques(viewerActor, { q: "variant" }).total).toBe(0);
  expect(requireVisibleTechnique(viewerActor, variant.slug).technique.status).toBe("archived");

  const renamed = updateTechnique(admin, choke.id, technique("Rear Naked Choke", { slug: "rnc", confirmDuplicate: true }));
  expect(renamed.slug).toBe("rnc");
  expect(requireVisibleTechnique(null, "rear-naked-choke").technique.slug).toBe("rnc");

  const found = searchTechniques(admin, { q: "knee line" });
  expect(found.items.map((item) => item.name)).toContain("Knee Cut Pass");
});

test("a frame from the video becomes the library still and a later choice replaces it", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bjj-media-"));
  const previousDir = process.env.MEDIA_LOCAL_DIR;
  process.env.MEDIA_LOCAL_DIR = dir;
  try {
    const admin = await adminActor();
    seedTaxonomyIfEmpty();
    const created = createTechnique(admin, technique("Frame Test"));
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x11, 0x22, 0xd9]);
    const detected = { kind: "image" as const, mime: "image/jpeg" as const, extension: "jpg" as const };
    const first = addImage(admin, {
      techniqueId: created.id,
      altText: "Still from video",
      originalFilename: "still.jpg",
      buffer: jpeg,
      detected,
      mediaType: "video_still",
      coverIfEmpty: true,
    });
    expect(get<{ cover_media_id: string }>("SELECT cover_media_id FROM techniques WHERE id = ?", [created.id])?.cover_media_id).toBe(first);

    const diagram = addImage(admin, {
      techniqueId: created.id,
      altText: "Diagram",
      originalFilename: "diagram.jpg",
      buffer: jpeg,
      detected,
      makeCover: false,
    });
    expect(get<{ cover_media_id: string }>("SELECT cover_media_id FROM techniques WHERE id = ?", [created.id])?.cover_media_id).toBe(first);

    const second = addImage(admin, {
      techniqueId: created.id,
      altText: "Chosen frame",
      originalFilename: "still.jpg",
      buffer: jpeg,
      detected,
      mediaType: "video_still",
      makeCover: true,
    });
    expect(second).not.toBe(first);
    expect(get<{ cover_media_id: string }>("SELECT cover_media_id FROM techniques WHERE id = ?", [created.id])?.cover_media_id).toBe(second);
    const images = listImages(created.id);
    expect(images.map((image) => image.id)).toEqual([diagram, second]);
    expect(images.find((image) => image.id === second)?.media_type).toBe("video_still");

    const skipped = addImage(admin, {
      techniqueId: created.id,
      altText: "Ignored",
      originalFilename: "still.jpg",
      buffer: jpeg,
      detected,
      mediaType: "video_still",
      coverIfEmpty: true,
    });
    expect(skipped).toBe(second);
    expect(listImages(created.id)).toHaveLength(2);
  } finally {
    if (previousDir === undefined) delete process.env.MEDIA_LOCAL_DIR;
    else process.env.MEDIA_LOCAL_DIR = previousDir;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("a system can sit inside another and the parent still finds its techniques", async () => {
  const admin = await adminActor();
  const passing = createSystem(admin, { name: "Passing Shelf", description: "Passes" });
  const outside = createSystem(admin, { name: "Outside Passing", parentId: passing });
  const throwBy = createSystem(admin, { name: "Throw By", description: "Throw-bys", parentId: outside });
  expect(get<{ parent_id: string }>("SELECT parent_id FROM systems WHERE id = ?", [throwBy])?.parent_id).toBe(outside);
  const created = createTechnique(admin, technique("Knee Slice From Throw By", {
    systemIds: [throwBy],
    primarySystemId: throwBy,
  }));
  expect(searchTechniques(admin, { systemIds: [passing] }).items.map((item) => item.id)).toContain(created.id);
  expect(searchTechniques(admin, { systemIds: [outside] }).items.map((item) => item.id)).toContain(created.id);
  expect(searchTechniques(admin, { systemIds: [passing], homeOnly: true }).items.map((item) => item.id)).not.toContain(created.id);
  expect(searchTechniques(admin, { systemIds: [throwBy], homeOnly: true }).items.map((item) => item.id)).toContain(created.id);
  const mount = createSystem(admin, { name: "Mount Shelf", description: "Mount" });
  const guest = createTechnique(admin, technique("Guest Pass", { systemIds: [passing, mount], primarySystemId: mount }));
  expect(techniquesForSystemClass(admin, passing).map((item) => item.techniqueId)).toEqual([created.id]);
  expect(techniquesForSystemClass(admin, passing).map((item) => item.techniqueId)).not.toContain(guest.id);
  const source = createClass(admin, {
    title: "Throw-by rounds",
    classDate: "2026-11-02",
    classType: "gi",
    status: "completed",
    description: "Outside passing.",
    objectives: "",
    notes: "Keep the hip line",
    warmupNotes: "Shrimps",
    reflections: "",
    instructors: [],
    techniques: [{ techniqueId: created.id, notes: "First" }],
  });
  const copied = techniquesFromClass(admin, source);
  expect(copied.techniques.map((item) => item.techniqueId)).toEqual([created.id]);
  expect(copied.techniques[0]?.notes).toBe("First");
  expect(copied.notes).toBe("Keep the hip line");
  run(
    `INSERT INTO technique_videos (
      id, technique_id, title, description, video_type, storage_provider, storage_key, original_filename,
      mime_type, file_size, sort_order, is_primary, upload_status, timestamp_notes, created_at
    ) VALUES (?, ?, 'Throw-by detail', '', 'main', 'local', 'videos/missing.mp4', 'clip.mp4', 'video/mp4', 10, 0, 1, 'ready', '[]', '2026-11-02T00:00:00.000Z')`,
    ["vid_throw", created.id],
  );
  run(
    `INSERT INTO technique_videos (
      id, technique_id, title, description, video_type, storage_provider, storage_key, original_filename,
      mime_type, file_size, sort_order, is_primary, upload_status, timestamp_notes, created_at
    ) VALUES (?, ?, 'Still uploading', '', 'detail', 'local', 'videos/uploading.mp4', 'clip.mp4', 'video/mp4', 10, 1, 0, 'uploading', '[]', '2026-11-02T00:00:00.000Z')`,
    ["vid_uploading", created.id],
  );
  expect(classTechniques(source, admin)[0]?.videos.map((video) => video.title)).toEqual(["Throw-by detail"]);
  expect(systemTechniqueCount(passing, false)).toBe(2);
  expect(() => updateSystem(admin, passing, { name: "Passing Shelf", description: "Passes", parentId: throwBy })).toThrow(/loop/);
  const choices = systemParentChoices(throwBy);
  expect(choices.map((item) => item.id)).toContain(outside);
  expect(choices.map((item) => item.id)).not.toContain(throwBy);
  expect(systemParentChoices(outside).map((item) => item.id)).not.toContain(throwBy);
  updateSystem(admin, throwBy, { name: "Throw By", description: "Throw-bys", parentId: passing });
  expect(get<{ parent_id: string }>("SELECT parent_id FROM systems WHERE id = ?", [throwBy])?.parent_id).toBe(passing);

  let deep = passing;
  for (const name of ["Depth Two", "Depth Three", "Depth Four", "Depth Five", "Depth Six"]) {
    deep = createSystem(admin, { name, parentId: deep });
  }
  expect(() => updateSystem(admin, throwBy, { name: "Throw By", description: "Throw-bys", parentId: deep })).toThrow(/too deeply/);
  expect(get<{ parent_id: string }>("SELECT parent_id FROM systems WHERE id = ?", [throwBy])?.parent_id).toBe(passing);
});

test("an old category becomes a system inside its parent", () => {
  const legacy = path.join(os.tmpdir(), `bjj-legacy-${crypto.randomUUID()}.db`);
  const raw = new DatabaseSync(legacy);
  raw.exec(`
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
    INSERT INTO schema_migrations (version, applied_at) VALUES (1, '2020-01-01T00:00:00.000Z');
    CREATE TABLE systems (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '',
      parent_id TEXT, sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE techniques (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE technique_systems (
      technique_id TEXT NOT NULL, system_id TEXT NOT NULL, is_primary INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (technique_id, system_id)
    );
    CREATE TABLE categories (
      id TEXT PRIMARY KEY, system_id TEXT NOT NULL, parent_id TEXT, name TEXT NOT NULL, slug TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '', sort_order INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE technique_categories (
      technique_id TEXT NOT NULL, category_id TEXT NOT NULL, is_primary INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (technique_id, category_id)
    );
  `);
  const stamp = "2020-01-01T00:00:00.000Z";
  raw.prepare("INSERT INTO systems (id, name, slug, description, parent_id, sort_order, status, created_at, updated_at) VALUES (?, ?, ?, '', NULL, 0, 'active', ?, ?)").run("sys_guard-system", "Guard System", "guard-system", stamp, stamp);
  raw.prepare("INSERT INTO systems (id, name, slug, description, parent_id, sort_order, status, created_at, updated_at) VALUES (?, ?, ?, '', NULL, 1, 'active', ?, ?)").run("sys_mount", "Mount", "mount", stamp, stamp);
  raw.prepare("INSERT INTO categories (id, system_id, parent_id, name, slug, description, sort_order, status, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, '', 0, 'active', ?, ?)").run("cat_guard-system_closed-guard", "sys_guard-system", "Closed guard", "closed-guard", stamp, stamp);
  raw.prepare("INSERT INTO categories (id, system_id, parent_id, name, slug, description, sort_order, status, created_at, updated_at) VALUES (?, ?, NULL, ?, ?, '', 1, 'active', ?, ?)").run("cat_mount_submissions", "sys_mount", "Submissions", "submissions", stamp, stamp);
  raw.prepare("INSERT INTO techniques (id, name) VALUES (?, ?)").run("tech_posture", "Closed Guard Posture Break");
  raw.prepare("INSERT INTO technique_systems (technique_id, system_id, is_primary) VALUES (?, ?, 1)").run("tech_posture", "sys_guard-system");
  raw.prepare("INSERT INTO technique_categories (technique_id, category_id, is_primary) VALUES (?, ?, 1)").run("tech_posture", "cat_guard-system_closed-guard");
  raw.close();
  resetDbForTests(legacy);

  const child = get<{ parent_id: string; slug: string; name: string }>("SELECT parent_id, slug, name FROM systems WHERE id = ?", ["sys_guard-system_closed-guard"]);
  expect(child).toMatchObject({ parent_id: "sys_guard-system", slug: "guard-system-closed-guard", name: "Closed guard" });
  expect(get<{ slug: string }>("SELECT slug FROM systems WHERE id = ?", ["sys_mount_submissions"])?.slug).toBe("mount-submissions");
  expect(get<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'categories'")).toBeUndefined();
  const links = get<{ system_id: string; is_primary: number }>("SELECT system_id, is_primary FROM technique_systems WHERE technique_id = ?", ["tech_posture"]);
  expect(links).toEqual({ system_id: "sys_guard-system_closed-guard", is_primary: 1 });
});

test("a stored one-hour class length becomes 45 minutes", () => {
  expect(getSettings().defaultDurationMinutes).toBe(45);

  const hour = path.join(os.tmpdir(), `bjj-hour-${crypto.randomUUID()}.db`);
  const kept = path.join(os.tmpdir(), `bjj-kept-${crypto.randomUUID()}.db`);
  try {
    writeLengthDb(hour, "60");
    resetDbForTests(hour);
    expect(get<{ value: string }>("SELECT value FROM app_settings WHERE key = ?", ["defaultDurationMinutes"])?.value).toBe("45");

    writeLengthDb(kept, "90");
    resetDbForTests(kept);
    expect(getSettings().defaultDurationMinutes).toBe(90);
  } finally {
    resetDbForTests(file);
    for (const target of [hour, kept]) {
      for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(target + suffix, { force: true });
    }
  }
});

function writeLengthDb(target: string, minutes: string) {
  const raw = new DatabaseSync(target);
  raw.exec(`
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
    INSERT INTO schema_migrations (version, applied_at) VALUES (2, '2020-01-01T00:00:00.000Z');
    CREATE TABLE app_settings (
      key TEXT PRIMARY KEY, value TEXT NOT NULL, type TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL
    );
  `);
  raw.prepare("INSERT INTO app_settings (key, value, type, updated_by, updated_at) VALUES ('defaultDurationMinutes', ?, 'number', NULL, '2020-01-01T00:00:00.000Z')").run(minutes);
  raw.close();
}

test("a concept on a class is not counted as taught", async () => {
  const admin = await adminActor();
  expect(seedTaxonomyIfEmpty()).toBe(true);
  const taught = createTechnique(admin, technique("Hip Bump Sweep"));
  const concept = createTechnique(admin, technique("Knee Shield Frame", { techniqueTypes: ["control"] }));
  const classId = createClass(admin, {
    title: "Closed guard concepts",
    classDate: "2026-11-12",
    classType: "gi",
    status: "completed",
    description: "",
    objectives: "",
    notes: "",
    warmupNotes: "",
    reflections: "",
    instructors: [],
    techniques: [
      { techniqueId: taught.id, notes: "" },
      { techniqueId: concept.id, notes: "Show the frame.", concept: true },
    ],
  });
  const rows = classTechniques(classId, admin);
  expect(rows.find((row) => row.techniqueId === concept.id)?.concept).toBe(true);
  expect(rows.find((row) => row.techniqueId === taught.id)?.concept).toBe(false);
  const cards = searchTechniques(admin, { sort: "frequent", pageSize: 20 });
  expect(cards.items.find((item) => item.id === taught.id)?.taughtCount).toBe(1);
  expect(cards.items.find((item) => item.id === concept.id)?.taughtCount).toBe(0);
  expect(teachingHistory(concept.id, admin)[0]?.concept).toBe(1);
  expect(techniquesFromClass(admin, classId).techniques.find((item) => item.techniqueId === concept.id)?.concept).toBe(true);
});

test("media signatures reject renamed files", () => {
  const mp4 = Buffer.alloc(16);
  mp4.write("ftyp", 4, "ascii");
  expect(detectMedia(mp4)?.mime).toBe("video/mp4");
  const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00]);
  expect(detectMedia(webm)?.mime).toBe("video/webm");
  expect(detectMedia(webm)?.extension).toBe("webm");
  const fake = Buffer.from("not a video");
  expect(detectMedia(fake)).toBeNull();
  expect(() => permanentlyDeleteTechnique({ id: "x", name: "x", email: "x", role: "editor", active: true }, "missing")).toThrow(PermissionError);
});
