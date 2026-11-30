import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { resetDbForTests } from "../src/lib/db";
import { PermissionError, ValidationError } from "../src/lib/errors";
import { get } from "../src/lib/db";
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
} from "../src/lib/services/classes";
import { createSystem, seedTaxonomyIfEmpty, systemTechniqueCount, updateSystem } from "../src/lib/services/taxonomy";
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
    systemIds: ["sys_back-system"],
    primarySystemId: "sys_back-system",
    categoryIds: ["cat_back-system_submissions"],
    primaryCategoryId: "cat_back-system_submissions",
    tagNames: ["connection"],
    relations: [],
    ...overrides,
  };
}

test("taxonomy seed, technique identity, and class links stay relational", async () => {
  const admin = await adminActor();
  expect(seedTaxonomyIfEmpty()).toBe(true);
  expect(seedTaxonomyIfEmpty()).toBe(false);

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
      systemIds: ["sys_half-guard"],
      primarySystemId: "sys_half-guard",
      categoryIds: ["cat_half-guard_passing"],
      primaryCategoryId: "cat_half-guard_passing",
      summary: "Knee slice through half guard.",
      steps: [{ text: "Free the knee line" }],
    }),
  );
  updateTechnique(
    admin,
    choke.id,
    technique("Rear Naked Choke", {
      systemIds: ["sys_back-system", "sys_transitions"],
      primarySystemId: "sys_back-system",
      categoryIds: ["cat_back-system_submissions"],
      primaryCategoryId: "cat_back-system_submissions",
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
    categoryIds: [],
    primaryCategoryId: "",
  }));
  expect(searchTechniques(admin, { systemIds: [passing] }).items.map((item) => item.id)).toContain(created.id);
  expect(searchTechniques(admin, { systemIds: [outside] }).items.map((item) => item.id)).toContain(created.id);
  expect(systemTechniqueCount(passing, false)).toBe(1);
  expect(() => updateSystem(admin, passing, { name: "Passing Shelf", description: "Passes", parentId: throwBy })).toThrow(/loop/);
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
