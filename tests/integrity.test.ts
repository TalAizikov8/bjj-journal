import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { resetDbForTests } from "../src/lib/db";
import { PermissionError, ValidationError } from "../src/lib/errors";
import { detectMedia } from "../src/lib/media-sniff";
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
import { seedTaxonomyIfEmpty } from "../src/lib/services/taxonomy";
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

test("media signatures reject renamed files", () => {
  const mp4 = Buffer.alloc(16);
  mp4.write("ftyp", 4, "ascii");
  expect(detectMedia(mp4)?.mime).toBe("video/mp4");
  const fake = Buffer.from("not a video");
  expect(detectMedia(fake)).toBeNull();
  expect(() => permanentlyDeleteTechnique({ id: "x", name: "x", email: "x", role: "editor", active: true }, "missing")).toThrow(PermissionError);
});
