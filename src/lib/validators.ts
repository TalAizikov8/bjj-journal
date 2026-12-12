import { z } from "zod";
import { RELATION_TYPES } from "./constants";

const relationType = z.enum(RELATION_TYPES.map((item) => item.value) as [string, ...string[]]);

export const techniqueInputSchema = z.object({
  name: z.string().trim().min(2, "Give the technique a name.").max(160),
  slug: z.string().trim().max(80).optional().nullable(),
  confirmDuplicate: z.boolean().optional(),
  alternateNames: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  summary: z.string().trim().max(400).default(""),
  explanation: z.string().max(20000).default(""),
  steps: z.array(z.object({ id: z.string().optional(), text: z.string().trim().min(1).max(1000) })).max(40).default([]),
  keyDetails: z.array(z.string().trim().min(1).max(400)).max(30).default([]),
  commonMistakes: z.array(z.string().trim().min(1).max(400)).max(30).default([]),
  techniqueTypes: z.array(z.string().trim().min(1)).max(12).default([]),
  giStatus: z.enum(["gi", "nogi", "both"]),
  difficulty: z.string().trim().min(1),
  status: z.enum(["draft", "published", "archived"]),
  systemIds: z.array(z.string()).max(40).default([]),
  primarySystemId: z.string().nullable().optional(),
  /** Order inside each ticked system (1 = first). A missing key keeps the saved order; null clears it. */
  systemPositions: z.record(z.string(), z.number().int().min(1).max(9999).nullable()).optional(),
  tagNames: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  relations: z
    .array(
      z.object({
        targetId: z.string().min(1),
        type: relationType,
        notes: z.string().max(400).optional().default(""),
      }),
    )
    .max(40)
    .default([]),
});

export const quickTechniqueSchema = z.object({
  name: z.string().trim().min(2, "Give the technique a name.").max(160),
  summary: z.string().trim().max(400).default(""),
  systemId: z.string().nullable().optional(),
  giStatus: z.enum(["gi", "nogi", "both"]),
  techniqueType: z.string().nullable().optional(),
  difficulty: z.string().nullable().optional(),
  confirmDuplicate: z.boolean().optional(),
});

const timeField = z
  .string()
  .trim()
  .regex(/^\d{2}:\d{2}$/, "Use a time like 18:30.")
  .nullable()
  .optional();

export const classInputSchema = z.object({
  title: z.string().trim().min(2, "Give the class a title.").max(160),
  classDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  startTime: timeField,
  endTime: timeField,
  classType: z.string().trim().min(1),
  status: z.enum(["planned", "completed", "cancelled"]),
  description: z.string().max(8000).default(""),
  objectives: z.string().max(4000).default(""),
  notes: z.string().max(8000).default(""),
  warmupNotes: z.string().max(4000).default(""),
  reflections: z.string().max(8000).default(""),
  instructors: z
    .array(
      z.object({
        userId: z.string().nullable(),
        label: z.string().trim().min(1).max(120),
      }),
    )
    .max(8)
    .default([]),
  techniques: z
    .array(
      z.object({
        techniqueId: z.string().min(1),
        notes: z.string().max(2000).default(""),
        concept: z.boolean().optional(),
      }),
    )
    .max(80)
    .default([]),
});

export const accountSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
});

export const passwordSchema = z.object({
  currentPassword: z.string().min(1),
  nextPassword: z.string().min(10, "Use at least 10 characters.").max(200),
});

export const newUserSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  role: z.enum(["admin", "editor", "viewer"]),
  password: z.string().min(10, "Use at least 10 characters.").max(200),
});

export const setupSchema = newUserSchema.omit({ role: true });

export type TechniqueInput = z.infer<typeof techniqueInputSchema>;
export type QuickTechniqueInput = z.infer<typeof quickTechniqueSchema>;
export type ClassInput = z.infer<typeof classInputSchema>;
