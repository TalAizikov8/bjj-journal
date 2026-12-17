import fs from "fs";
import os from "os";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, test } from "vitest";
import { all, get, resetDbForTests } from "../src/lib/db";
import { searchTechniques, techniqueSequence } from "../src/lib/services/catalogue";
import { createSystem, seedTaxonomyIfEmpty, seriesTechniques, setSeriesOrder, systemFamilyIds } from "../src/lib/services/taxonomy";
import { createTechnique, techniqueTaxonomy, updateTechnique } from "../src/lib/services/techniques";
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

function technique(name: string, systemIds: string[], positions?: TechniqueInput["systemPositions"]): TechniqueInput {
  return {
    name,
    confirmDuplicate: false,
    alternateNames: [],
    summary: `${name} summary`,
    explanation: "",
    steps: [],
    keyDetails: [],
    commonMistakes: [],
    techniqueTypes: ["sweep"],
    giStatus: "both",
    difficulty: "beginner",
    status: "published",
    systemIds,
    primarySystemId: systemIds[0] ?? null,
    systemPositions: positions,
    tagNames: [],
    relations: [],
  };
}

test("a series lists numbered techniques first, in order, then the rest oldest first", async () => {
  const admin = await adminActor();
  seedTaxonomyIfEmpty();
  const series = createSystem(admin, { name: "Knee Levers Test" });
  const other = createSystem(admin, { name: "Other Shelf" });
  const unification = createTechnique(admin, technique("Unification", [series], { [series]: 3 }));
  const followUps = createTechnique(admin, technique("Follow-Ups", [series, other], { [series]: 2, [other]: 1 }));
  const extra = createTechnique(admin, technique("Extra Drill", [series]));
  const lever = createTechnique(admin, technique("The Knee Lever", [series], { [series]: 1 }));

  const page = searchTechniques(admin, { systemIds: [series], homeOnly: true, orderSystemIds: [series], pageSize: 60 });
  expect(page.items.map((item) => item.name)).toEqual(["The Knee Lever", "Follow-Ups", "Unification", "Extra Drill"]);
  expect(page.items.map((item) => item.position)).toEqual([1, 2, 3, null]);

  const filed = searchTechniques(admin, { systemIds: [series], orderSystemIds: systemFamilyIds(series), pageSize: 60 });
  expect(filed.items.map((item) => item.name)).toEqual(["The Knee Lever", "Follow-Ups", "Unification", "Extra Drill"]);
  expect(seriesTechniques(series).map((item) => item.name)).toEqual(["The Knee Lever", "Follow-Ups", "Unification", "Extra Drill"]);
  expect(seriesTechniques(other).map((item) => [item.name, item.position])).toEqual([["Follow-Ups", 1]]);

  // Saving without positions keeps the saved numbers; null clears one.
  updateTechnique(admin, unification.id, technique("Unification", [series]));
  expect(techniqueTaxonomy(unification.id).systems[0].position).toBe(3);
  updateTechnique(admin, followUps.id, technique("Follow-Ups", [series, other], { [other]: null }));
  const links = techniqueTaxonomy(followUps.id).systems;
  expect(links.find((item) => item.id === series)?.position).toBe(2);
  expect(links.find((item) => item.id === other)?.position).toBeNull();

  setSeriesOrder(admin, series, [extra.id, lever.id, followUps.id, unification.id]);
  expect(seriesTechniques(series).map((item) => [item.name, item.position])).toEqual([
    ["Extra Drill", 1],
    ["The Knee Lever", 2],
    ["Follow-Ups", 3],
    ["Unification", 4],
  ]);

  const filters = { systemIds: [series], homeOnly: true, orderSystemIds: [series] };
  const first = techniqueSequence(admin, extra.id, filters);
  expect(first).toMatchObject({ index: 0, total: 4, previous: null, next: { name: "The Knee Lever", slug: lever.slug } });
  const middle = techniqueSequence(admin, followUps.id, filters);
  expect(middle).toMatchObject({
    index: 2,
    total: 4,
    previous: { name: "The Knee Lever", slug: lever.slug },
    next: { name: "Unification", slug: unification.slug },
  });
});

test("an existing journal gains the order column without losing links, and the published series are numbered", () => {
  const legacy = path.join(os.tmpdir(), `bjj-order-${crypto.randomUUID()}.db`);
  const raw = new DatabaseSync(legacy);
  raw.exec(`
    CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
    INSERT INTO schema_migrations (version, applied_at) VALUES (1, 'x'), (2, 'x'), (3, 'x'), (4, 'x'), (5, 'x');
    CREATE TABLE systems (id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE);
    CREATE TABLE techniques (id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE technique_systems (
      technique_id TEXT NOT NULL, system_id TEXT NOT NULL, is_primary INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (technique_id, system_id)
    );
    INSERT INTO systems VALUES ('s1', 'Knee Levers and Butterfly Hooks', 'knee-levers-and-butterfly-hooks'), ('s2', 'Elsewhere', 'elsewhere');
    INSERT INTO techniques VALUES ('t1', 'Unification of Butterfly Hooks and Knee Levers'), ('t2', 'The Knee Lever'),
      ('t3', 'Knee Lever Follow-Ups (Upper vs Lower Body Base)'), ('t4', 'Something Else');
    INSERT INTO technique_systems VALUES ('t1', 's1', 1), ('t2', 's1', 1), ('t3', 's1', 1), ('t4', 's1', 0), ('t2', 's2', 0);
  `);
  raw.close();
  resetDbForTests(legacy);
  try {
    const rows = all<{ technique_id: string; system_id: string; is_primary: number; position: number | null }>(
      "SELECT technique_id, system_id, is_primary, position FROM technique_systems ORDER BY system_id, technique_id",
    );
    expect(rows).toEqual([
      { technique_id: "t1", system_id: "s1", is_primary: 1, position: 3 },
      { technique_id: "t2", system_id: "s1", is_primary: 1, position: 1 },
      { technique_id: "t3", system_id: "s1", is_primary: 1, position: 2 },
      { technique_id: "t4", system_id: "s1", is_primary: 0, position: null },
      { technique_id: "t2", system_id: "s2", is_primary: 0, position: null },
    ]);
    expect(get<{ version: number }>("SELECT MAX(version) AS version FROM schema_migrations")?.version).toBe(10);
  } finally {
    for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(legacy + suffix, { force: true });
  }
});
