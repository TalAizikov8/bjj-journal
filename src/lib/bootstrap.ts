import { getDb, run } from "./db";
import { isUniqueConstraint } from "./errors";
import { hashPasswordSync } from "./password";
import { getSettings, saveSettings } from "./settings";
import { loadExamplesIfNeeded } from "./services/examples";
import { seedTaxonomyIfEmpty } from "./services/taxonomy";
import { userCount } from "./services/users";
import { newId, nowIso } from "./slug";

export async function ensureAppReady() {
  const { persistJournal, pullJournal } = await import("./remote-journal");
  await pullJournal();
  getDb();
  seedTaxonomyIfEmpty();
  loadExamplesIfNeeded();
  ensurePublicDemo();
  await persistJournal();
}

// A public host has no setup conversation. Visitors can read published notes,
// and an administrator already exists so the first stranger cannot claim the site.
function ensurePublicDemo() {
  if (process.env.PUBLIC_DEMO !== "true") return;
  if (getSettings().browsePolicy !== "public") saveSettings({ browsePolicy: "public" }, null);
  if (userCount() > 0) return;
  const email = (process.env.DEMO_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.DEMO_ADMIN_PASSWORD || "";
  const name = (process.env.DEMO_ADMIN_NAME || "Coach").trim() || "Coach";
  if (!email || password.length < 8) {
    throw new Error("PUBLIC_DEMO needs DEMO_ADMIN_EMAIL and a DEMO_ADMIN_PASSWORD of at least 8 characters.");
  }
  const stamp = nowIso();
  try {
    run(
      `INSERT INTO users (id, name, email, password_hash, role, active, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)`,
      [newId("usr"), name, email, hashPasswordSync(password), stamp, stamp],
    );
  } catch (error) {
    if (!isUniqueConstraint(error)) throw error;
  }
}
