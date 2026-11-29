import { redirect } from "next/navigation";
import { ensureAppReady } from "./bootstrap";
import { PermissionError } from "./errors";
import { getSettings } from "./settings";
import { getCurrentUser } from "./session";
import { userCount } from "./services/users";
import type { Actor } from "./types";

export async function readerContext() {
  await ensureAppReady();
  if (userCount() === 0) redirect("/setup");
  const user = await getCurrentUser();
  const settings = getSettings();
  if (!user && settings.browsePolicy !== "public") redirect("/login");
  return { user, settings };
}

export async function signedInUser() {
  const { user } = await readerContext();
  if (!user) redirect("/login");
  return user;
}

export async function writerContext() {
  const user = await signedInUser();
  if (user.role === "viewer") throw new PermissionError();
  return user;
}

export async function adminContext() {
  const user = await signedInUser();
  if (user.role !== "admin") redirect("/dashboard?notice=forbidden");
  return user;
}

export function canWrite(user: Actor | null) {
  return Boolean(user && user.role !== "viewer");
}

export function safeNext(value: string) {
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/login") || value.startsWith("/setup")) return "/dashboard";
  return value;
}
