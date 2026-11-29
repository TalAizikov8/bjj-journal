import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import fs from "fs";
import path from "path";
import { cookies } from "next/headers";
import { get, run } from "./db";
import { nowIso } from "./slug";
import type { Actor, Role } from "./types";

const COOKIE = "bjj_session";
const THIRTY_DAYS = 1000 * 60 * 60 * 24 * 30;

function secret() {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  if (process.env.APP_ENV === "production" || process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET is required in production. See SETUP.md.");
  }
  const file = path.join(process.cwd(), "data", ".auth-secret");
  if (fs.existsSync(file)) return fs.readFileSync(file, "utf8").trim();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const created = randomBytes(32).toString("hex");
  fs.writeFileSync(file, created, { encoding: "utf8" });
  return created;
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function encode(data: { sid: string; exp: number }) {
  const body = Buffer.from(JSON.stringify(data)).toString("base64url");
  return `${body}.${sign(body)}`;
}

function decode(token: string) {
  const [body, signature] = token.split(".");
  if (!body || !signature) return null;
  const expected = sign(body);
  const actual = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (actual.length !== wanted.length || !timingSafeEqual(actual, wanted)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { sid: string; exp: number };
  } catch {
    return null;
  }
}

export async function createSession(userId: string) {
  const sid = crypto.randomUUID();
  const expires = new Date(Date.now() + THIRTY_DAYS);
  run("INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)", [sid, userId, expires.toISOString(), nowIso()]);
  const jar = await cookies();
  jar.set(COOKIE, encode({ sid, exp: expires.getTime() }), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) {
    const decoded = decode(token);
    if (decoded?.sid) run("DELETE FROM sessions WHERE id = ?", [decoded.sid]);
  }
  jar.set(COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
}

export async function getCurrentUser(): Promise<Actor | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const decoded = decode(token);
  if (!decoded || decoded.exp < Date.now()) return null;
  const row = get<{ id: string; name: string; email: string; role: Role; active: number; expires_at: string }>(
    `SELECT u.id, u.name, u.email, u.role, u.active, s.expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    [decoded.sid],
  );
  if (!row || row.active !== 1 || Date.parse(row.expires_at) < Date.now()) return null;
  return { id: row.id, name: row.name, email: row.email, role: row.role, active: true };
}
