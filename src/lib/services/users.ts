import { audit } from "../audit";
import { all, countOf, get, run, tx } from "../db";
import { PermissionError, ValidationError, isUniqueConstraint } from "../errors";
import { hashPassword, verifyPassword } from "../password";
import { newId, nowIso } from "../slug";
import type { Actor, Role } from "../types";

type UserRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: number;
  created_at: string;
  password_hash?: string;
};

function toActor(row: UserRow): Actor {
  return { id: row.id, name: row.name, email: row.email, role: row.role, active: row.active === 1 };
}

export function listUsers() {
  return all<UserRow>(
    "SELECT id, name, email, role, active, created_at FROM users ORDER BY name COLLATE NOCASE",
  ).map(toActor);
}

export function userCount() {
  return countOf("SELECT COUNT(*) AS total FROM users");
}

export function activeAdminCount(exceptId?: string) {
  if (exceptId) {
    return countOf("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND active = 1 AND id != ?", [exceptId]);
  }
  return countOf("SELECT COUNT(*) AS total FROM users WHERE role = 'admin' AND active = 1");
}

export async function createFirstAdmin(input: { name: string; email: string; password: string }) {
  if (userCount() > 0) throw new ValidationError("An administrator already exists. Sign in instead.");
  const passwordHash = await hashPassword(input.password);
  const id = newId("usr");
  const stamp = nowIso();
  try {
    tx(() => {
      run(
        `INSERT INTO users (id, name, email, password_hash, role, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)`,
        [id, input.name.trim(), input.email.trim().toLowerCase(), passwordHash, stamp, stamp],
      );
      audit(id, "user.setup", "user", id, "Created the first administrator.");
    });
  } catch (error) {
    if (isUniqueConstraint(error)) throw new ValidationError("That email is already in use.", { email: "That email is already in use." });
    throw error;
  }
  return id;
}

export async function authenticate(email: string, password: string) {
  const row = get<UserRow & { password_hash: string }>(
    "SELECT id, name, email, role, active, created_at, password_hash FROM users WHERE email = ?",
    [email.trim().toLowerCase()],
  );
  if (!row) {
    await hashPassword(password);
    return null;
  }
  const matches = await verifyPassword(password, row.password_hash);
  if (!matches || row.active !== 1) return null;
  return toActor(row);
}

export async function createUser(actor: Actor, input: { name: string; email: string; password: string; role: Role }) {
  if (actor.role !== "admin") throw new PermissionError();
  const passwordHash = await hashPassword(input.password);
  const id = newId("usr");
  const stamp = nowIso();
  try {
    tx(() => {
      run(
        `INSERT INTO users (id, name, email, password_hash, role, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        [id, input.name.trim(), input.email.trim().toLowerCase(), passwordHash, input.role, stamp, stamp],
      );
      audit(actor.id, "user.create", "user", id, `Added ${input.name.trim()} as ${input.role}.`);
    });
  } catch (error) {
    if (isUniqueConstraint(error)) throw new ValidationError("That email is already in use.", { email: "That email is already in use." });
    throw error;
  }
  return id;
}

export function updateUserAccess(actor: Actor, userId: string, patch: { role?: Role; active?: boolean }) {
  if (actor.role !== "admin") throw new PermissionError();
  const existing = get<UserRow>("SELECT id, name, email, role, active, created_at FROM users WHERE id = ?", [userId]);
  if (!existing) throw new ValidationError("That person could not be found.");
  const nextRole = patch.role ?? existing.role;
  const nextActive = patch.active === undefined ? existing.active === 1 : patch.active;
  const removesLastAdmin = existing.role === "admin" && existing.active === 1 && (nextRole !== "admin" || !nextActive);
  if (removesLastAdmin && activeAdminCount(existing.id) === 0) {
    throw new ValidationError("Keep at least one active administrator.");
  }
  if (actor.id === existing.id && !nextActive) throw new ValidationError("You cannot disable your own account while you are signed in.");
  tx(() => {
    run("UPDATE users SET role = ?, active = ?, updated_at = ? WHERE id = ?", [nextRole, nextActive ? 1 : 0, nowIso(), existing.id]);
    if (!nextActive) run("DELETE FROM sessions WHERE user_id = ?", [existing.id]);
    audit(actor.id, "user.access", "user", existing.id, `Updated access for ${existing.name}.`, { role: nextRole, active: nextActive });
  });
}

export async function updateOwnAccount(actor: Actor, input: { name: string; email: string }) {
  try {
    tx(() => {
      run("UPDATE users SET name = ?, email = ?, updated_at = ? WHERE id = ?", [
        input.name.trim(),
        input.email.trim().toLowerCase(),
        nowIso(),
        actor.id,
      ]);
      audit(actor.id, "user.profile", "user", actor.id, "Updated account details.");
    });
  } catch (error) {
    if (isUniqueConstraint(error)) throw new ValidationError("That email is already in use.", { email: "That email is already in use." });
    throw error;
  }
}

export async function changePassword(actor: Actor, currentPassword: string, nextPassword: string) {
  const row = get<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", [actor.id]);
  if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
    throw new ValidationError("The current password does not match.", { currentPassword: "The current password does not match." });
  }
  const passwordHash = await hashPassword(nextPassword);
  tx(() => {
    run("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?", [passwordHash, nowIso(), actor.id]);
    run("DELETE FROM sessions WHERE user_id = ?", [actor.id]);
    audit(actor.id, "user.password", "user", actor.id, "Changed their password.");
  });
}
