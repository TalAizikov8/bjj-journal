import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { resetDbForTests } from "../src/lib/db";
import { searchTechniques } from "../src/lib/services/catalogue";
import { classTechniques } from "../src/lib/services/classes";
import { clearExamples, loadExamples } from "../src/lib/services/examples";
import { seedTaxonomyIfEmpty } from "../src/lib/services/taxonomy";
import { teachingHistory } from "../src/lib/services/techniques";
import { createFirstAdmin, authenticate } from "../src/lib/services/users";

let file = "";

beforeEach(() => {
  file = path.join(os.tmpdir(), `bjj-ex-${crypto.randomUUID()}.db`);
  resetDbForTests(file);
});

afterEach(() => {
  resetDbForTests(path.join(os.tmpdir(), `bjj-ex-closed-${crypto.randomUUID()}.db`));
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(file + suffix, { force: true });
});

test("example library reuses one rear naked choke across classes", async () => {
  seedTaxonomyIfEmpty();
  expect(loadExamples(null).loaded).toBe(true);
  expect(loadExamples(null).loaded).toBe(false);
  const results = searchTechniques(null, { q: "mata leao" });
  expect(results.items.map((item) => item.id)).toEqual(["ex_rnc"]);
  const choke = results.items[0];
  const history = teachingHistory(choke.id, null);
  expect(history.map((row) => row.title)).toContain("Back Takes and the Rear Naked Choke");
  expect(history.map((row) => row.title)).toContain("De La Riva to the Back");
  expect(classTechniques("ex_cls_back", null).some((item) => item.techniqueId === "ex_rnc")).toBe(true);
  expect(classTechniques("ex_cls_bolo", null).some((item) => item.techniqueId === "ex_rnc")).toBe(true);
  await createFirstAdmin({ name: "Coach", email: "coach@example.com", password: "test-password-1" });
  const admin = await authenticate("coach@example.com", "test-password-1");
  if (!admin) throw new Error("login");
  clearExamples(admin);
  expect(searchTechniques(admin, {}).total).toBe(0);
});
