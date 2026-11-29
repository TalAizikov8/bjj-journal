"use server";

import { redirect } from "next/navigation";
import { actionError } from "../action-result";
import { safeNext, writerContext } from "../guard";
import { ensureAppReady } from "../bootstrap";
import { persistJournal } from "../remote-journal";
import { allowAttempt } from "../rate-limit";
import { createSession, destroySession } from "../session";
import { accountSchema, newUserSchema, passwordSchema, setupSchema } from "../validators";
import {
  authenticate,
  changePassword,
  createFirstAdmin,
  createUser,
  updateOwnAccount,
  updateUserAccess,
  userCount,
} from "../services/users";
import type { ActionResult } from "../types";
import type { Role } from "../types";

export async function setupAction(_state: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    await ensureAppReady();
    if (userCount() > 0) redirect("/login");
    const parsed = setupSchema.parse({
      name: formData.get("name"),
      email: formData.get("email"),
      password: formData.get("password"),
    });
    const id = await createFirstAdmin(parsed);
    await createSession(id);
  } catch (error) {
    if (typeof error === "object" && error && "digest" in error) throw error;
    return actionError(error);
  } finally {
    await persistJournal();
  }
  redirect("/dashboard");
}

export async function loginAction(_state: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    await ensureAppReady();
    if (userCount() === 0) redirect("/setup");
    const email = String(formData.get("email") || "");
    const password = String(formData.get("password") || "");
    const next = safeNext(String(formData.get("next") || "/dashboard"));
    if (!allowAttempt(email.trim().toLowerCase() || "blank")) {
      return { ok: false, error: "Too many sign-in attempts. Wait a few minutes and try again." };
    }
    const user = await authenticate(email, password);
    if (!user) return { ok: false, error: "That email and password do not match, or the account is disabled." };
    await createSession(user.id);
    redirect(next);
  } catch (error) {
    if (typeof error === "object" && error && "digest" in error) throw error;
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function logoutAction() {
  try {
    await ensureAppReady();
    await destroySession();
  } finally {
    await persistJournal();
  }
  redirect("/login");
}

export async function updateAccountAction(_state: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    const user = await writerContext().catch(async () => {
      const { signedInUser } = await import("../guard");
      return signedInUser();
    });
    const parsed = accountSchema.parse({ name: formData.get("name"), email: formData.get("email") });
    await updateOwnAccount(user, parsed);
    return { ok: true, message: "Account details saved." };
  } catch (error) {
    if (typeof error === "object" && error && "digest" in error) throw error;
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function changePasswordAction(_state: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    const { signedInUser } = await import("../guard");
    const user = await signedInUser();
    const parsed = passwordSchema.parse({
      currentPassword: formData.get("currentPassword"),
      nextPassword: formData.get("nextPassword"),
    });
    await changePassword(user, parsed.currentPassword, parsed.nextPassword);
    await createSession(user.id);
    return { ok: true, message: "Password changed. Other sessions were signed out." };
  } catch (error) {
    if (typeof error === "object" && error && "digest" in error) throw error;
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function createUserAction(_state: ActionResult | null, formData: FormData): Promise<ActionResult> {
  try {
    const { adminContext } = await import("../guard");
    const admin = await adminContext();
    const parsed = newUserSchema.parse({
      name: formData.get("name"),
      email: formData.get("email"),
      role: formData.get("role"),
      password: formData.get("password"),
    });
    await createUser(admin, { ...parsed, role: parsed.role as Role });
    return { ok: true, message: "Person added. Share the password with them. It will not be shown again." };
  } catch (error) {
    if (typeof error === "object" && error && "digest" in error) throw error;
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function updateAccessAction(formData: FormData): Promise<void> {
  try {
    const { adminContext } = await import("../guard");
    const admin = await adminContext();
    const userId = String(formData.get("userId") || "");
    const role = String(formData.get("role") || "viewer") as Role;
    const active = formData.get("active") === "1";
    await updateUserAccess(admin, userId, { role, active });
  } finally {
    await persistJournal();
  }
}
