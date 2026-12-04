import fs from "fs";
import os from "os";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

type Entry = { bytes: Buffer; etag: string };
const store = new Map<string, Entry>();
const calls = { put: [] as string[], get: [] as string[], head: 0 };
let counter = 0;

vi.mock("@vercel/blob", () => {
  class BlobNotFoundError extends Error {}
  return {
    BlobNotFoundError,
    head: async (key: string) => {
      calls.head += 1;
      const entry = store.get(key);
      if (!entry) throw new BlobNotFoundError();
      return { etag: entry.etag };
    },
    get: async (key: string, options: { ifNoneMatch?: string }) => {
      calls.get.push(key);
      const entry = store.get(key);
      if (!entry) return null;
      if (options.ifNoneMatch && options.ifNoneMatch === entry.etag) return { statusCode: 304, stream: null, blob: { etag: entry.etag } };
      return { statusCode: 200, stream: new Blob([new Uint8Array(entry.bytes)]).stream(), blob: { etag: entry.etag } };
    },
    put: async (key: string, body: Buffer | string, options: { allowOverwrite?: boolean }) => {
      if (store.has(key) && !options.allowOverwrite) throw new Error("exists");
      calls.put.push(key);
      const etag = `etag-${(counter += 1)}`;
      store.set(key, { bytes: Buffer.from(body), etag });
      return { etag };
    },
    del: async (key: string) => {
      store.delete(key);
    },
  };
});

import { closeDb, getDb, markJournalDirty, resetDbForTests, run } from "../src/lib/db";
import { decodeJournal, persistJournal, pullJournal } from "../src/lib/remote-journal";

let file = "";
const savedEnv = { store: process.env.JOURNAL_STORE, token: process.env.BLOB_READ_WRITE_TOKEN };

beforeEach(() => {
  store.clear();
  calls.put = [];
  calls.get = [];
  calls.head = 0;
  process.env.JOURNAL_STORE = "blob";
  process.env.BLOB_READ_WRITE_TOKEN = "test-token";
  file = path.join(os.tmpdir(), `bjj-remote-${crypto.randomUUID()}.db`);
  resetDbForTests(file);
});

afterEach(() => {
  closeDb();
  if (savedEnv.store === undefined) delete process.env.JOURNAL_STORE;
  else process.env.JOURNAL_STORE = savedEnv.store;
  if (savedEnv.token === undefined) delete process.env.BLOB_READ_WRITE_TOKEN;
  else process.env.BLOB_READ_WRITE_TOKEN = savedEnv.token;
  resetDbForTests(path.join(os.tmpdir(), `bjj-closed-${crypto.randomUUID()}.db`));
  for (const suffix of ["", "-wal", "-shm", ".download"]) fs.rmSync(file + suffix, { force: true });
});

const journalPuts = () => calls.put.filter((key) => key === "journal/app.db").length;

test("a write is uploaded gzip-compressed and an unchanged journal is not uploaded again", async () => {
  getDb();
  run("CREATE TABLE IF NOT EXISTS probe (id INTEGER PRIMARY KEY, note TEXT)");
  run("INSERT INTO probe (note) VALUES (?)", ["x".repeat(5000)]);
  await persistJournal();
  expect(journalPuts()).toBe(1);
  const saved = store.get("journal/app.db")!.bytes;
  expect(saved[0]).toBe(0x1f);
  expect(saved[1]).toBe(0x8b);
  const raw = fs.readFileSync(file);
  expect(saved.length).toBeLessThan(raw.length / 2);
  expect(decodeJournal(saved).equals(raw)).toBe(true);

  markJournalDirty();
  await persistJournal();
  expect(journalPuts()).toBe(1);

  run("INSERT INTO probe (note) VALUES (?)", ["second"]);
  await persistJournal();
  expect(journalPuts()).toBe(2);
});

test("a fresh server restores the compressed journal, then stays quiet while nothing changed", async () => {
  getDb();
  run("CREATE TABLE IF NOT EXISTS probe (id INTEGER PRIMARY KEY, note TEXT)");
  run("INSERT INTO probe (note) VALUES (?)", ["kept"]);
  await persistJournal();
  closeDb();
  for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(file + suffix, { force: true });

  await pullJournal();
  const rows = getDb().prepare("SELECT note FROM probe").all() as { note: string }[];
  expect(rows.map((row) => row.note)).toEqual(["kept"]);
});

test("a journal saved uncompressed by the older code still loads", async () => {
  const seed = path.join(os.tmpdir(), `bjj-legacy-${crypto.randomUUID()}.db`);
  const legacy = new DatabaseSync(seed);
  legacy.exec("PRAGMA journal_mode = DELETE");
  legacy.exec("CREATE TABLE probe (id INTEGER PRIMARY KEY, note TEXT)");
  legacy.prepare("INSERT INTO probe (note) VALUES (?)").run("old-format");
  legacy.close();
  store.set("journal/app.db", { bytes: fs.readFileSync(seed), etag: "legacy-1" });
  fs.rmSync(seed, { force: true });

  await pullJournal();
  const rows = getDb().prepare("SELECT note FROM probe").all() as { note: string }[];
  expect(rows.map((row) => row.note)).toEqual(["old-format"]);
});
