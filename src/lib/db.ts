import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import { foldCategoriesIntoSystems } from "./fold-categories";
import { seedPlannedClasses } from "./planned-classes";
import { backfillSeriesOrder } from "./series-order-backfill";
import { SCHEMA_SQL } from "./schema";

type SqlValue = string | number | bigint | null | Uint8Array;

type DbState = {
  db?: DatabaseSync;
  ready?: boolean;
  dirty?: boolean;
};

const globalState = globalThis as typeof globalThis & { __bjjDb?: DbState };

function state() {
  if (!globalState.__bjjDb) globalState.__bjjDb = {};
  return globalState.__bjjDb;
}

export function databaseFile() {
  return path.resolve(process.env.DATABASE_PATH || path.join(process.cwd(), "data", "app.db"));
}

function openFile() {
  const file = databaseFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA busy_timeout = 5000");
  return db;
}

function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    )
  `);
  const current = db.prepare("SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations").get() as { version: number };
  if (current.version < 1) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(SCHEMA_SQL);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(1, new Date().toISOString());
      db.exec("COMMIT");
      markJournalDirty();
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // The transaction may already be closed.
      }
      throw error;
    }
  }
  if (current.version < 2) {
    db.exec("BEGIN IMMEDIATE");
    try {
      foldCategoriesIntoSystems(db);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(2, new Date().toISOString());
      db.exec("COMMIT");
      markJournalDirty();
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // The transaction may already be closed.
      }
      throw error;
    }
  }
  if (current.version < 3) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const settings = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'app_settings'").get();
      if (settings) {
        const row = db.prepare("SELECT value FROM app_settings WHERE key = ?").get("defaultDurationMinutes") as { value: string } | undefined;
        if (!row || row.value === "60") {
          db.prepare(
            `INSERT INTO app_settings (key, value, type, updated_by, updated_at)
             VALUES (?, '45', 'number', NULL, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, type = excluded.type, updated_at = excluded.updated_at`,
          ).run("defaultDurationMinutes", new Date().toISOString());
        }
      }
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(3, new Date().toISOString());
      db.exec("COMMIT");
      markJournalDirty();
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // The transaction may already be closed.
      }
      throw error;
    }
  }
  if (current.version < 4) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const table = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'class_techniques'").get();
      if (table) {
        const columns = db.prepare("PRAGMA table_info(class_techniques)").all() as { name: string }[];
        if (!columns.some((column) => column.name === "is_concept")) {
          db.exec("ALTER TABLE class_techniques ADD COLUMN is_concept INTEGER NOT NULL DEFAULT 0");
        }
      }
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(4, new Date().toISOString());
      db.exec("COMMIT");
      markJournalDirty();
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // The transaction may already be closed.
      }
      throw error;
    }
  }
  if (current.version < 5) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS instructionals (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT NOT NULL UNIQUE,
          instructor TEXT NOT NULL DEFAULT '',
          notes TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);
      const videos = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'technique_videos'").get();
      if (videos) {
        const columns = db.prepare("PRAGMA table_info(technique_videos)").all() as { name: string }[];
        if (!columns.some((column) => column.name === "instructional_id")) {
          db.exec("ALTER TABLE technique_videos ADD COLUMN instructional_id TEXT REFERENCES instructionals(id) ON DELETE SET NULL");
        }
        if (!columns.some((column) => column.name === "instructional_order")) {
          db.exec("ALTER TABLE technique_videos ADD COLUMN instructional_order INTEGER NOT NULL DEFAULT 0");
        }
        db.exec("CREATE INDEX IF NOT EXISTS idx_videos_instructional ON technique_videos(instructional_id, instructional_order)");
      }
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(5, new Date().toISOString());
      db.exec("COMMIT");
      markJournalDirty();
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // The transaction may already be closed.
      }
      throw error;
    }
  }
  if (current.version < 6) {
    // Order inside a series: a nullable position on each technique-to-system link. Additive only.
    db.exec("BEGIN IMMEDIATE");
    try {
      const links = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'technique_systems'").get();
      if (links) {
        const columns = db.prepare("PRAGMA table_info(technique_systems)").all() as { name: string }[];
        if (!columns.some((column) => column.name === "position")) {
          db.exec("ALTER TABLE technique_systems ADD COLUMN position INTEGER");
        }
        db.exec("CREATE INDEX IF NOT EXISTS idx_ts_system_position ON technique_systems(system_id, position)");
      }
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(6, new Date().toISOString());
      db.exec("COMMIT");
      markJournalDirty();
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // The transaction may already be closed.
      }
      throw error;
    }
  }
  if (current.version < 7) {
    // One-off: number the series already published in teaching (video) order. Fills empty positions only.
    db.exec("BEGIN IMMEDIATE");
    try {
      const updated = backfillSeriesOrder(db);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(7, new Date().toISOString());
      db.exec("COMMIT");
      if (updated) console.info(`series order backfill: ${updated} positions set`);
      markJournalDirty();
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // The transaction may already be closed.
      }
      throw error;
    }
  }
  if (current.version < 8) {
    // One-off: the two Half Guard Retention lesson plans. Matches techniques by slug; never overwrites a class.
    db.exec("BEGIN IMMEDIATE");
    try {
      const created = seedPlannedClasses(db);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(8, new Date().toISOString());
      db.exec("COMMIT");
      if (created) console.info(`planned classes: ${created} created`);
      markJournalDirty();
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // The transaction may already be closed.
      }
      throw error;
    }
  }
  if (current.version < 9) {
    // One-off: the Float Passing (Leg Pummeling) lesson plan. Matches techniques by slug; never overwrites a class.
    db.exec("BEGIN IMMEDIATE");
    try {
      const created = seedPlannedClasses(db);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(9, new Date().toISOString());
      db.exec("COMMIT");
      if (created) console.info(`planned classes: ${created} created`);
      markJournalDirty();
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // The transaction may already be closed.
      }
      throw error;
    }
  }
  if (current.version < 10) {
    // One-off: the two Body Lock Passing lesson plans. Matches techniques by slug; never overwrites a class.
    db.exec("BEGIN IMMEDIATE");
    try {
      const created = seedPlannedClasses(db);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(10, new Date().toISOString());
      db.exec("COMMIT");
      if (created) console.info(`planned classes: ${created} created`);
      markJournalDirty();
    } catch (error) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // The transaction may already be closed.
      }
      throw error;
    }
  }
}

export function getDb() {
  const current = state();
  if (!current.db) current.db = openFile();
  if (!current.ready) {
    migrate(current.db);
    current.ready = true;
  }
  return current.db;
}

export function resetDbForTests(file: string) {
  const current = state();
  if (current.db) {
    try {
      current.db.close();
    } catch {
      // Already closed.
    }
  }
  current.db = undefined;
  current.ready = false;
  current.dirty = false;
  process.env.DATABASE_PATH = file;
  process.env.SEED_DEMO = "false";
}

export function markJournalDirty() {
  if (process.env.JOURNAL_STORE === "blob") state().dirty = true;
}

export function journalDirty() {
  return Boolean(state().dirty);
}

export function clearJournalDirty() {
  state().dirty = false;
}

export function closeDb() {
  const current = state();
  if (current.db) {
    try {
      current.db.close();
    } catch {
      // Already closed.
    }
  }
  current.db = undefined;
  current.ready = false;
}

export function checkpointDb() {
  const db = state().db;
  if (db) db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
}

export function all<T>(sql: string, params: SqlValue[] = []) {
  return getDb().prepare(sql).all(...params) as T[];
}

export function get<T>(sql: string, params: SqlValue[] = []) {
  return getDb().prepare(sql).get(...params) as T | undefined;
}

export function run(sql: string, params: SqlValue[] = []) {
  const result = getDb().prepare(sql).run(...params);
  markJournalDirty();
  return result;
}

export function tx<T>(fn: () => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Ignore a rollback of an already closed transaction.
    }
    throw error;
  }
}

export function placeholders(count: number) {
  return Array.from({ length: count }, () => "?").join(", ");
}

export function countOf(sql: string, params: SqlValue[] = []) {
  const row = get<{ total: number }>(sql, params);
  return Number(row?.total ?? 0);
}
