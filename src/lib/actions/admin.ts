"use server";

import { revalidatePath } from "next/cache";
import { actionError } from "../action-result";
import { adminContext } from "../guard";
import { countOf } from "../db";
import { slugify } from "../slug";
import { getSettings, saveSettings } from "../settings";
import { importPortable } from "../services/portable";
import { persistJournal } from "../remote-journal";
import { flushBlobDeletions, retryPendingDeletions } from "../storage";
import {
  archiveCategory,
  archiveSystem,
  createCategory,
  createSystem,
  deleteCategory,
  deleteSystem,
  deleteTag,
  reorderCategories,
  reorderSystems,
  updateCategory,
  updateSystem,
  updateTag,
} from "../services/taxonomy";
import type { ActionResult, PublicSettings } from "../types";

function refresh() {
  revalidatePath("/", "layout");
}

function lines(value: FormDataEntryValue | null) {
  return String(value || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function mergeLabels(existing: { value: string; label: string }[], labels: string[]) {
  const used = new Set<string>();
  return labels.map((label) => {
    const match = existing.find((item) => item.label.toLowerCase() === label.toLowerCase() || item.value === slugify(label));
    let value = match?.value || slugify(label);
    if (used.has(value)) value = `${value}-${used.size + 1}`;
    used.add(value);
    return { value, label };
  });
}

export async function saveSettingsAction(formData: FormData): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    const current = getSettings();
    const classTypes = mergeLabels(current.classTypes, lines(formData.get("classTypes")));
    const techniqueTypes = mergeLabels(current.techniqueTypes, lines(formData.get("techniqueTypes")));
    const difficulties = mergeLabels(current.difficulties, lines(formData.get("difficulties")));
    for (const removed of current.classTypes.filter((item) => !classTypes.some((next) => next.value === item.value))) {
      const used = countOf("SELECT COUNT(*) AS total FROM classes WHERE class_type = ?", [removed.value]);
      if (used) return { ok: false, error: `${removed.label} is used by ${used} classes. Rename it instead of removing it.` };
    }
    for (const removed of current.techniqueTypes.filter((item) => !techniqueTypes.some((next) => next.value === item.value))) {
      const used = countOf("SELECT COUNT(*) AS total FROM techniques t, json_each(t.technique_types) j WHERE j.value = ?", [removed.value]);
      if (used) return { ok: false, error: `${removed.label} is used by ${used} techniques.` };
    }
    const patch: Partial<PublicSettings> = {
      siteName: String(formData.get("siteName") || current.siteName).trim() || current.siteName,
      tagline: String(formData.get("tagline") || ""),
      description: String(formData.get("description") || ""),
      timezone: String(formData.get("timezone") || current.timezone),
      dateFormat: formData.get("dateFormat") === "mdy" ? "mdy" : "dmy",
      weekStartsOn: formData.get("weekStartsOn") === "sunday" ? "sunday" : "monday",
      theme: (String(formData.get("theme") || "dark") as PublicSettings["theme"]),
      accent: (String(formData.get("accent") || "gold") as PublicSettings["accent"]),
      density: formData.get("density") === "compact" ? "compact" : "comfortable",
      defaultLanding: (String(formData.get("defaultLanding") || "dashboard") as PublicSettings["defaultLanding"]),
      browsePolicy: formData.get("browsePolicy") === "public" ? "public" : "private",
      defaultClassStatus: (String(formData.get("defaultClassStatus") || "completed") as PublicSettings["defaultClassStatus"]),
      defaultClassType: String(formData.get("defaultClassType") || current.defaultClassType),
      defaultDurationMinutes: Number(formData.get("defaultDurationMinutes") || 60),
      defaultTechniqueStatus: (String(formData.get("defaultTechniqueStatus") || "draft") as PublicSettings["defaultTechniqueStatus"]),
      defaultDifficulty: String(formData.get("defaultDifficulty") || current.defaultDifficulty),
      defaultGiStatus: (String(formData.get("defaultGiStatus") || "both") as PublicSettings["defaultGiStatus"]),
      defaultSort: (String(formData.get("defaultSort") || "recent") as PublicSettings["defaultSort"]),
      draftsInSearch: formData.get("draftsInSearch") === "1",
      maxVideoUploadMb: Number(formData.get("maxVideoUploadMb") || current.maxVideoUploadMb),
      maxImageUploadMb: Number(formData.get("maxImageUploadMb") || current.maxImageUploadMb),
      uploadHelp: String(formData.get("uploadHelp") || ""),
      classTypes,
      techniqueTypes,
      difficulties,
    };
    saveSettings(patch, admin.id);
    refresh();
    return { ok: true, message: "Settings saved." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function createSystemAction(formData: FormData): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    createSystem(admin, { name: String(formData.get("name") || ""), description: String(formData.get("description") || ""), parentId: String(formData.get("parentId") || "") || null });
    refresh();
    return { ok: true, message: "System added." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function updateSystemAction(formData: FormData): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    updateSystem(admin, String(formData.get("id") || ""), {
      name: String(formData.get("name") || ""),
      description: String(formData.get("description") || ""),
      parentId: String(formData.get("parentId") || "") || null,
    });
    refresh();
    return { ok: true, message: "System updated." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function archiveSystemAction(id: string, archived: boolean): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    archiveSystem(admin, id, archived);
    refresh();
    return { ok: true };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function deleteSystemAction(id: string): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    deleteSystem(admin, id);
    refresh();
    return { ok: true, message: "System deleted." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function reorderSystemsAction(ids: string[]): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    reorderSystems(admin, ids);
    refresh();
    return { ok: true };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function createCategoryAction(formData: FormData): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    createCategory(admin, {
      systemId: String(formData.get("systemId") || ""),
      parentId: String(formData.get("parentId") || "") || null,
      name: String(formData.get("name") || ""),
      description: String(formData.get("description") || ""),
    });
    refresh();
    return { ok: true, message: "Category added." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function updateCategoryAction(formData: FormData): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    updateCategory(admin, String(formData.get("id") || ""), {
      name: String(formData.get("name") || ""),
      description: String(formData.get("description") || ""),
      systemId: String(formData.get("systemId") || ""),
      parentId: String(formData.get("parentId") || "") || null,
    });
    refresh();
    return { ok: true, message: "Category updated." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function archiveCategoryAction(id: string, archived: boolean): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    archiveCategory(admin, id, archived);
    refresh();
    return { ok: true };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    deleteCategory(admin, id);
    refresh();
    return { ok: true, message: "Category deleted." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function reorderCategoriesAction(ids: string[]): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    reorderCategories(admin, ids);
    refresh();
    return { ok: true };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function updateTagAction(formData: FormData): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    updateTag(admin, String(formData.get("id") || ""), String(formData.get("name") || ""), String(formData.get("description") || ""));
    refresh();
    return { ok: true };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function deleteTagAction(id: string): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    deleteTag(admin, id);
    refresh();
    return { ok: true, message: "Tag deleted. Techniques that used it were unlinked, not deleted." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function importAction(formData: FormData): Promise<ActionResult<{ inserted: number; skipped: number }>> {
  try {
    const admin = await adminContext();
    const file = formData.get("file");
    const text = file instanceof File ? await file.text() : String(formData.get("json") || "");
    const parsed = JSON.parse(text) as unknown;
    const report = importPortable(admin, parsed);
    refresh();
    return { ok: true, data: report, message: `Added ${report.inserted}. Left ${report.skipped} existing records untouched.` };
  } catch (error) {
    if (error instanceof SyntaxError) return { ok: false, error: "That file is not valid JSON." };
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function retryCleanupAction(): Promise<ActionResult> {
  try {
    const admin = await adminContext();
    const result = retryPendingDeletions(admin.id);
    await flushBlobDeletions();
    const left = countOf("SELECT COUNT(*) AS total FROM media_deletions WHERE status = 'pending'");
    const deleted = Math.max(0, result.pending - left);
    return { ok: true, message: `Cleaned ${deleted} of ${result.pending} pending files.` };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}
