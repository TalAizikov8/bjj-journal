import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ensureAppReady } from "../src/lib/bootstrap";
import { resetDbForTests } from "../src/lib/db";
import { exampleCounts } from "../src/lib/services/examples";
import { getSettings } from "../src/lib/settings";
import { authenticate, userCount } from "../src/lib/services/users";

let file = "";

beforeEach(() => {
  file = path.join(os.tmpdir(), `bjj-demo-${crypto.randomUUID()}.db`);
  resetDbForTests(file);
  process.env.PUBLIC_DEMO = "true";
  process.env.SEED_DEMO = "true";
  process.env.DEMO_ADMIN_NAME = "Coach";
  process.env.DEMO_ADMIN_EMAIL = "coach@example.com";
  process.env.DEMO_ADMIN_PASSWORD = "test-password-1";
});

afterEach(() => {
  delete process.env.PUBLIC_DEMO;
  delete process.env.DEMO_ADMIN_NAME;
  delete process.env.DEMO_ADMIN_EMAIL;
  delete process.env.DEMO_ADMIN_PASSWORD;
  resetDbForTests(path.join(os.tmpdir(), `bjj-demo-closed-${crypto.randomUUID()}.db`));
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(file + suffix, { force: true });
});

test("public demo shows the library and does not leave setup open", async () => {
  await ensureAppReady();
  expect(userCount()).toBe(1);
  expect(getSettings().browsePolicy).toBe("public");
  expect(exampleCounts().techniques).toBeGreaterThan(0);
  const admin = await authenticate("coach@example.com", "test-password-1");
  expect(admin?.role).toBe("admin");
  await ensureAppReady();
  expect(userCount()).toBe(1);
});

test("public demo refuses to boot without an administrator password", async () => {
  delete process.env.DEMO_ADMIN_PASSWORD;
  await expect(ensureAppReady()).rejects.toThrow(/DEMO_ADMIN_PASSWORD/);
  expect(userCount()).toBe(0);
});
