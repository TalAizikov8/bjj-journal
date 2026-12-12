import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { all, resetDbForTests } from "../src/lib/db";
import { createTechnique, techniqueRelations, updateTechnique } from "../src/lib/services/techniques";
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

function technique(name: string, overrides: Partial<TechniqueInput> = {}): TechniqueInput {
  return {
    name,
    confirmDuplicate: false,
    alternateNames: [],
    summary: `${name} summary`,
    explanation: "",
    steps: [],
    keyDetails: [],
    commonMistakes: [],
    techniqueTypes: ["submission"],
    giStatus: "both",
    difficulty: "beginner",
    status: "published",
    systemIds: [],
    primarySystemId: null,
    tagNames: [],
    relations: [],
    ...overrides,
  };
}

const storedRows = () => all<{ source_technique_id: string; target_technique_id: string }>("SELECT source_technique_id, target_technique_id FROM technique_relations");

test("a link stored on both sides is listed once on each technique", async () => {
  const admin = await adminActor();
  const a = createTechnique(admin, technique("Alpha"));
  const b = createTechnique(admin, technique("Beta"));
  updateTechnique(admin, a.id, technique("Alpha", { relations: [{ targetId: b.id, type: "related", notes: "" }] }));
  updateTechnique(admin, b.id, technique("Beta", { relations: [{ targetId: a.id, type: "related", notes: "" }] }));
  expect(storedRows()).toHaveLength(2);

  const fromA = techniqueRelations(a.id);
  expect(fromA.map((item) => item.technique.id)).toEqual([b.id]);
  expect(fromA[0].outgoing).toBe(true);
  const fromB = techniqueRelations(b.id);
  expect(fromB.map((item) => item.technique.id)).toEqual([a.id]);
  expect(fromB[0].outgoing).toBe(true);
});

test("when the two stored rows have different labels the outgoing row is kept so the edit form still lists it", async () => {
  const admin = await adminActor();
  const a = createTechnique(admin, technique("Alpha"));
  const b = createTechnique(admin, technique("Beta"));
  updateTechnique(admin, a.id, technique("Alpha", { relations: [{ targetId: b.id, type: "setup_for", notes: "" }] }));
  updateTechnique(admin, b.id, technique("Beta", { relations: [{ targetId: a.id, type: "related", notes: "" }] }));
  const fromA = techniqueRelations(a.id);
  expect(fromA).toHaveLength(1);
  expect(fromA[0].outgoing).toBe(true);
  expect(fromA[0].label).toBe("Sets up");
  const fromB = techniqueRelations(b.id);
  expect(fromB).toHaveLength(1);
  expect(fromB[0].outgoing).toBe(true);
  expect(fromB[0].label).toBe("Related");
});

test("removing a link from one edit form removes both stored directions", async () => {
  const admin = await adminActor();
  const a = createTechnique(admin, technique("Alpha"));
  const b = createTechnique(admin, technique("Beta"));
  const c = createTechnique(admin, technique("Gamma"));
  updateTechnique(admin, a.id, technique("Alpha", { relations: [{ targetId: b.id, type: "related", notes: "" }, { targetId: c.id, type: "related", notes: "" }] }));
  updateTechnique(admin, b.id, technique("Beta", { relations: [{ targetId: a.id, type: "related", notes: "" }] }));
  updateTechnique(admin, c.id, technique("Gamma", { relations: [{ targetId: a.id, type: "related", notes: "" }] }));
  expect(storedRows()).toHaveLength(4);

  // Edit form of A lists its outgoing links; the user removes B and keeps C.
  updateTechnique(admin, a.id, technique("Alpha", { relations: [{ targetId: c.id, type: "related", notes: "" }] }));
  expect(techniqueRelations(a.id).map((item) => item.technique.id)).toEqual([c.id]);
  expect(techniqueRelations(b.id)).toHaveLength(0);
  expect(storedRows()).toHaveLength(2);
});

test("saving a technique leaves links that only the other side stored", async () => {
  const admin = await adminActor();
  const a = createTechnique(admin, technique("Alpha"));
  const b = createTechnique(admin, technique("Beta"));
  updateTechnique(admin, b.id, technique("Beta", { relations: [{ targetId: a.id, type: "related", notes: "" }] }));
  // A's edit form does not list the incoming link, so saving A with no relations must not delete it.
  updateTechnique(admin, a.id, technique("Alpha", { summary: "changed", relations: [] }));
  expect(techniqueRelations(a.id).map((item) => item.technique.id)).toEqual([b.id]);
  expect(storedRows()).toHaveLength(1);
});
