"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { actionError } from "../action-result";
import { adminContext, writerContext } from "../guard";
import { getCurrentUser } from "../session";
import { ensureAppReady } from "../bootstrap";
import { persistJournal } from "../remote-journal";
import { setPreference } from "../settings";
import {
  addTechniquesToClass,
  archiveClass,
  createClass,
  deleteClass,
  duplicateClass,
  removeTechniqueFromClass,
  reorderClassTechniques,
  techniquesForSystemClass,
  techniquesFromClass,
  updateClass,
  updateClassTechniqueNotes,
} from "../services/classes";
import { deleteView, saveView } from "../services/catalogue";
import { clearExamples, loadExamples } from "../services/examples";
import {
  createInstructional,
  deleteInstructional,
  moveInstructionalVideo,
  updateInstructional,
} from "../services/instructionals";
import { deleteImage, deleteVideo, setCover, updateVideo } from "../services/media";
import {
  createTechnique,
  permanentlyDeleteTechnique,
  setTechniqueStatus,
  updateTechnique,
} from "../services/techniques";
import { classInputSchema, quickTechniqueSchema, techniqueInputSchema } from "../validators";
import { getSettings } from "../settings";
import type { ActionResult } from "../types";
import type { TechniqueStatus, VideoType } from "../types";

function refresh() {
  revalidatePath("/", "layout");
}

export async function saveTechniqueAction(input: unknown, techniqueId?: string): Promise<ActionResult<{ id: string; slug: string }>> {
  try {
    const user = await writerContext();
    const parsed = techniqueInputSchema.parse(input);
    const saved = techniqueId ? updateTechnique(user, techniqueId, parsed) : createTechnique(user, parsed);
    refresh();
    return { ok: true, data: saved, message: "Technique saved." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function quickTechniqueAction(input: unknown): Promise<ActionResult<{ id: string; name: string; slug: string; summary: string }>> {
  try {
    const user = await writerContext();
    const parsed = quickTechniqueSchema.parse(input);
    const settings = getSettings();
    const saved = createTechnique(user, {
      name: parsed.name,
      summary: parsed.summary,
      confirmDuplicate: parsed.confirmDuplicate,
      alternateNames: [],
      explanation: "",
      steps: [],
      keyDetails: [],
      commonMistakes: [],
      techniqueTypes: parsed.techniqueType ? [parsed.techniqueType] : [],
      giStatus: parsed.giStatus,
      difficulty: parsed.difficulty || settings.defaultDifficulty,
      status: settings.defaultTechniqueStatus,
      systemIds: parsed.systemId ? [parsed.systemId] : [],
      primarySystemId: parsed.systemId || null,
      tagNames: [],
      relations: [],
    });
    refresh();
    return { ok: true, data: { ...saved, name: parsed.name, summary: parsed.summary } };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function setTechniqueStatusAction(id: string, status: TechniqueStatus): Promise<ActionResult> {
  try {
    const user = await writerContext();
    setTechniqueStatus(user, id, status);
    refresh();
    return { ok: true, message: status === "archived" ? "Technique archived. Classes that used it still exist." : "Status updated." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function bulkStatusAction(ids: string[], status: TechniqueStatus): Promise<ActionResult> {
  try {
    const user = await writerContext();
    for (const id of ids) setTechniqueStatus(user, id, status);
    refresh();
    return { ok: true, message: `Updated ${ids.length} technique${ids.length === 1 ? "" : "s"}.` };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function deleteTechniqueAction(id: string): Promise<ActionResult> {
  try {
    const user = await adminContext();
    permanentlyDeleteTechnique(user, id);
    refresh();
    return { ok: true, message: "Technique deleted. The classes remain." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function saveClassAction(input: unknown, classId?: string): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await writerContext();
    const parsed = classInputSchema.parse(input);
    if (classId) {
      updateClass(user, classId, parsed);
      refresh();
      return { ok: true, data: { id: classId }, message: "Class saved." };
    }
    const id = createClass(user, parsed);
    refresh();
    return { ok: true, data: { id }, message: "Class saved." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function addToClassAction(classId: string, techniqueIds: string[]): Promise<ActionResult<{ added: string[]; skipped: string[] }>> {
  try {
    const user = await writerContext();
    const result = addTechniquesToClass(user, classId, techniqueIds);
    refresh();
    const message = result.added.length
      ? `Added ${result.added.length}. ${result.skipped.length ? `${result.skipped.length} already on the class.` : ""}`
      : "Those techniques are already on the class.";
    return { ok: true, data: result, message };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function removeFromClassAction(classId: string, techniqueId: string): Promise<ActionResult> {
  try {
    const user = await writerContext();
    removeTechniqueFromClass(user, classId, techniqueId);
    refresh();
    return { ok: true, message: "Removed from this class. The technique is still in the library." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function reorderClassAction(classId: string, orderedIds: string[]): Promise<ActionResult> {
  try {
    const user = await writerContext();
    reorderClassTechniques(user, classId, orderedIds);
    refresh();
    return { ok: true, message: "Teaching order saved." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function classNotesAction(classId: string, techniqueId: string, notes: string): Promise<ActionResult> {
  try {
    const user = await writerContext();
    updateClassTechniqueNotes(user, classId, techniqueId, notes);
    refresh();
    return { ok: true };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function systemTechniquesAction(systemId: string): Promise<ActionResult<{ techniques: { techniqueId: string; name: string; summary: string; systemName: string | null; notes: string; concept: boolean }[] }>> {
  try {
    const user = await writerContext();
    const techniques = techniquesForSystemClass(user, systemId);
    return { ok: true, data: { techniques } };
  } catch (error) {
    return actionError(error);
  }
}

export async function classCopyAction(classId: string): Promise<ActionResult<{
  title: string;
  description: string;
  objectives: string;
  warmupNotes: string;
  notes: string;
  techniques: { techniqueId: string; name: string; summary: string; systemName: string | null; notes: string; concept: boolean }[];
}>> {
  try {
    const user = await writerContext();
    return { ok: true, data: techniquesFromClass(user, classId) };
  } catch (error) {
    return actionError(error);
  }
}

export async function duplicateClassAction(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await writerContext();
    const copyId = duplicateClass(user, id);
    refresh();
    return { ok: true, data: { id: copyId } };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function archiveClassAction(id: string, archived: boolean): Promise<ActionResult> {
  try {
    const user = await writerContext();
    archiveClass(user, id, archived);
    refresh();
    return { ok: true, message: archived ? "Class archived." : "Class restored." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function deleteClassAction(id: string): Promise<ActionResult> {
  try {
    const user = await adminContext();
    deleteClass(user, id);
    refresh();
    return { ok: true, message: "Class deleted. Its techniques are still in the library." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function rememberViewAction(key: string, value: string): Promise<void> {
  try {
    await ensureAppReady();
    const user = await getCurrentUser();
    if (!user) return;
    if (!["classes.view", "techniques.layout", "classes.layout"].includes(key)) return;
    setPreference(user.id, key, value);
  } finally {
    await persistJournal();
  }
}

export async function saveViewAction(name: string, entity: string, query: string): Promise<ActionResult> {
  try {
    const user = await writerContext();
    saveView(user, name, entity, query);
    refresh();
    return { ok: true, message: "View saved." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function deleteViewAction(id: string): Promise<ActionResult> {
  try {
    const user = await writerContext();
    deleteView(user, id);
    refresh();
    return { ok: true };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function updateVideoAction(input: {
  id: string;
  title: string;
  videoType: VideoType;
  description: string;
  notes: { seconds: number; note: string }[];
  isPrimary: boolean;
  instructionalId?: string | null;
  durationSeconds?: number | null;
  width?: number | null;
  height?: number | null;
}): Promise<ActionResult> {
  try {
    const user = await writerContext();
    updateVideo(user, input.id, input);
    refresh();
    return { ok: true, message: "Video details saved." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

function formFailure(error: unknown): never {
  const result = actionError(error);
  throw new Error(result.error || "That could not be saved.");
}

export async function createInstructionalAction(formData: FormData): Promise<void> {
  let slug = "";
  try {
    const user = await writerContext();
    slug = createInstructional(user, {
      name: String(formData.get("name") || ""),
      instructor: String(formData.get("instructor") || ""),
    }).slug;
    refresh();
  } catch (error) {
    formFailure(error);
  } finally {
    await persistJournal();
  }
  redirect(`/instructionals/${slug}`);
}

export async function updateInstructionalAction(id: string, formData: FormData): Promise<void> {
  try {
    const user = await writerContext();
    updateInstructional(user, id, {
      name: String(formData.get("name") || ""),
      instructor: String(formData.get("instructor") || ""),
      notes: String(formData.get("notes") || ""),
    });
    refresh();
  } catch (error) {
    formFailure(error);
  } finally {
    await persistJournal();
  }
}

export async function deleteInstructionalAction(id: string): Promise<void> {
  try {
    const user = await writerContext();
    deleteInstructional(user, id);
    refresh();
  } catch (error) {
    formFailure(error);
  } finally {
    await persistJournal();
  }
  redirect("/instructionals");
}

export async function moveInstructionalVideoAction(videoId: string, direction: -1 | 1) {
  try {
    const user = await writerContext();
    moveInstructionalVideo(user, videoId, direction);
    refresh();
    return { ok: true };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function deleteVideoAction(id: string): Promise<ActionResult> {
  try {
    const user = await writerContext();
    deleteVideo(user, id);
    refresh();
    return { ok: true, message: "Video removed." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function deleteImageAction(id: string): Promise<ActionResult> {
  try {
    const user = await writerContext();
    deleteImage(user, id);
    refresh();
    return { ok: true };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function setCoverAction(techniqueId: string, imageId: string | null): Promise<ActionResult> {
  try {
    const user = await writerContext();
    setCover(user, techniqueId, imageId);
    refresh();
    return { ok: true };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function loadExamplesAction(): Promise<ActionResult> {
  try {
    const user = await adminContext();
    const result = loadExamples(user);
    refresh();
    return { ok: true, message: result.loaded ? "Example library loaded. It is labeled Example." : "Examples are already loaded." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}

export async function clearExamplesAction(): Promise<ActionResult> {
  try {
    const user = await adminContext();
    clearExamples(user);
    refresh();
    return { ok: true, message: "Example classes and techniques were removed. Your own records were kept." };
  } catch (error) {
    return actionError(error);
  } finally {
    await persistJournal();
  }
}
