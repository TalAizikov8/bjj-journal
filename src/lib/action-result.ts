import { ZodError } from "zod";
import { NotFoundError, PermissionError, ValidationError } from "./errors";
import { StorageError } from "./storage";
import type { ActionResult } from "./types";

export function actionError(error: unknown): ActionResult<never> {
  if (error instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "form";
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Check the highlighted fields and try again.", fieldErrors };
  }
  if (error instanceof ValidationError) {
    return { ok: false, error: error.message, fieldErrors: error.fieldErrors, code: error.code };
  }
  if (error instanceof PermissionError || error instanceof NotFoundError || error instanceof StorageError) {
    return { ok: false, error: error.message };
  }
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(JSON.stringify({ level: "error", msg: message }));
  return { ok: false, error: "That could not be saved. Your last change was not kept. Try again." };
}
