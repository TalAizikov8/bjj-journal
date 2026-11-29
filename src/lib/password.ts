import { randomBytes, scryptSync, scrypt as scryptCallback, timingSafeEqual } from "crypto";
import { promisify } from "util";

const scrypt = promisify(scryptCallback);

function encodeScrypt(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64);
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export function hashPasswordSync(password: string) {
  return encodeScrypt(password);
}

export async function hashPassword(password: string) {
  return encodeScrypt(password);
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, salt, hex] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hex) return false;
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  const actual = Buffer.from(hex, "hex");
  if (actual.length !== derived.length) return false;
  return timingSafeEqual(actual, derived);
}
