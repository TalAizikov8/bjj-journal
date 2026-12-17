import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { all, get, getDb, resetDbForTests, run } from "../src/lib/db";
import { parseClassNote } from "../src/lib/class-note";
import { PLANNED_CLASSES, seedPlannedClasses } from "../src/lib/planned-classes";
import { classInstructors, classTechniques, getClass } from "../src/lib/services/classes";
import { createTechnique } from "../src/lib/services/techniques";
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
    explanation: "",
    steps: [],
    keyDetails: [],
    commonMistakes: [],
    techniqueTypes: ["escape"],
    giStatus: "both",
    difficulty: "beginner",
    status: "published",
    systemIds: [],
    primarySystemId: null,
    tagNames: [],
    relations: [],
  } as TechniqueInput;
}

async function createAllTechniques() {
  const actor = await adminActor();
  const slugs = new Set(PLANNED_CLASSES.flatMap((plan) => plan.techniques.map((item) => item.slug)));
  for (const slug of slugs) createTechnique(actor, technique(slug.replace(/-/g, " ")));
  const stored = all<{ slug: string }>("SELECT slug FROM techniques").map((row) => row.slug);
  expect(stored.sort()).toEqual([...slugs].sort());
  return actor;
}

test("the planned classes have the agreed schedule and no technique twice in one class", () => {
  expect(PLANNED_CLASSES.map((plan) => [plan.title, plan.classDate, plan.startTime, plan.endTime])).toEqual([
    ["Half Guard Retention 1: Recovering From Butterfly Half", "2026-12-14", "18:00", "18:45"],
    ["Half Guard Retention 2: Knee Levers, Late Escapes and the Reverse Underhook", "2026-12-21", "18:00", "18:45"],
    ["Float Passing: Leg Pummeling", "2026-12-14", "18:45", "19:30"],
    ["Body Lock Passing 1: Getting the Body Lock and Passing", "2026-12-21", "18:45", "19:30"],
    ["Body Lock Passing 2: Follow-Ups, Tight Waist and Side Body Lock", "2026-12-28", "18:45", "19:30"],
  ]);
  for (const plan of PLANNED_CLASSES) {
    const slugs = plan.techniques.map((item) => item.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const item of plan.techniques) {
      expect(item.notes.length).toBeLessThanOrEqual(2000);
      const note = parseClassNote(item.notes);
      expect(note.heading).not.toBe("");
      expect(note.points.length).toBeGreaterThanOrEqual(3);
      expect(note.points.length).toBeLessThanOrEqual(5);
    }
  }
});

test("a fresh journal with no techniques gets no empty classes, and the migration is recorded", () => {
  getDb();
  expect(all("SELECT id FROM classes")).toHaveLength(0);
  expect(get<{ version: number }>("SELECT MAX(version) AS version FROM schema_migrations")?.version).toBe(10);
});

test("seeding creates every planned class in order, once, from the techniques that exist", async () => {
  const actor = await createAllTechniques();
  expect(seedPlannedClasses(getDb())).toBe(PLANNED_CLASSES.length);
  expect(seedPlannedClasses(getDb())).toBe(0);
  const [first, second] = PLANNED_CLASSES;
  const one = getClass(first.id);
  expect(one?.title).toBe(first.title);
  expect(one?.classDate).toBe("2026-12-14");
  expect(one?.startTime).toBe("18:00");
  expect(one?.endTime).toBe("18:45");
  expect(one?.status).toBe("planned");
  expect(classInstructors(first.id).map((item) => item.label)).toEqual(["Tal"]);
  const listed = classTechniques(first.id, actor);
  expect(listed.map((item) => item.slug)).toEqual(first.techniques.map((item) => item.slug));
  expect(listed[0].notes).toContain("6:00–6:08");
  expect(classTechniques(second.id, actor)).toHaveLength(second.techniques.length);
  expect(get<{ total: number }>("SELECT COUNT(*) AS total FROM class_search WHERE class_id = ?", [first.id])?.total).toBe(1);
});

test("migration 8 seeds an older journal on open and leaves an edited class alone on a repeat", async () => {
  await createAllTechniques();
  run("DELETE FROM schema_migrations WHERE version >= 8");
  resetDbForTests(file);
  getDb();
  expect(all("SELECT id FROM classes")).toHaveLength(PLANNED_CLASSES.length);
  expect(get<{ version: number }>("SELECT MAX(version) AS version FROM schema_migrations")?.version).toBe(10);
  run("UPDATE classes SET title = 'Renamed' WHERE id = ?", [PLANNED_CLASSES[0].id]);
  expect(seedPlannedClasses(getDb())).toBe(0);
  expect(getClass(PLANNED_CLASSES[0].id)?.title).toBe("Renamed");
});

test("a technique missing from the journal is skipped and the rest are kept", async () => {
  await createAllTechniques();
  run("DELETE FROM techniques WHERE slug = 'underover-defense'");
  expect(seedPlannedClasses(getDb())).toBe(PLANNED_CLASSES.length);
  const second = PLANNED_CLASSES[1];
  expect(all("SELECT id FROM class_techniques WHERE class_id = ?", [second.id])).toHaveLength(second.techniques.length - 1);
});

test("a class note splits into heading, explanation and coaching points; a plain note stays plain", () => {
  const note = parseClassNote("6:08–6:18 · Block 2\nWhy it matters.\nCoaching points:\n• One\n• Two wraps\ncontinues here\n• Three");
  expect(note.heading).toBe("6:08–6:18 · Block 2");
  expect(note.lead).toEqual(["Why it matters."]);
  expect(note.points).toEqual(["One", "Two wraps continues here", "Three"]);
  expect(parseClassNote("Just drill it slow.\nThen live.")).toEqual({ heading: "", lead: [], points: [], body: ["Just drill it slow.", "Then live."] });
  expect(parseClassNote("")).toEqual({ heading: "", lead: [], points: [], body: [] });
});

test("migration 9 adds the float passing class to a journal that already has the half guard classes", async () => {
  await createAllTechniques();
  expect(seedPlannedClasses(getDb(), PLANNED_CLASSES.slice(0, 2))).toBe(2);
  run("DELETE FROM classes WHERE id = ?", [PLANNED_CLASSES[2].id]);
  run("DELETE FROM schema_migrations WHERE version >= 9");
  resetDbForTests(file);
  getDb();
  const float = getClass(PLANNED_CLASSES[2].id);
  expect(float?.title).toBe("Float Passing: Leg Pummeling");
  expect(float?.startTime).toBe("18:45");
  expect(float?.endTime).toBe("19:30");
  expect(all("SELECT id FROM classes")).toHaveLength(PLANNED_CLASSES.length);
  expect(classInstructors(PLANNED_CLASSES[2].id).map((item) => item.label)).toEqual(["Tal"]);
});
