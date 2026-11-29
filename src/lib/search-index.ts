import { all, get, run } from "./db";
import { parseJson } from "./json";

export function toFtsQuery(raw: string) {
  const tokens = raw
    .toLowerCase()
    .replace(/["*^():{}+\-]/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
  if (!tokens.length) return null;
  return tokens.map((token) => `"${token.replaceAll('"', "")}"*`).join(" AND ");
}

export function reindexTechnique(id: string) {
  const technique = get<{
    id: string;
    name: string;
    alternate_names: string;
    summary: string;
    explanation: string;
    steps: string;
    key_details: string;
    common_mistakes: string;
  }>(
    `SELECT id, name, alternate_names, summary, explanation, steps, key_details, common_mistakes
     FROM techniques WHERE id = ?`,
    [id],
  );
  run("DELETE FROM technique_search WHERE technique_id = ?", [id]);
  if (!technique) return;
  const tags = all<{ name: string }>(
    `SELECT g.name FROM tags g
     JOIN technique_tags tt ON tt.tag_id = g.id
     WHERE tt.technique_id = ?`,
    [id],
  ).map((tag) => tag.name);
  const steps = parseJson<{ text?: string }[]>(technique.steps, []);
  const body = [
    technique.alternate_names,
    technique.summary,
    technique.explanation,
    steps.map((step) => step.text || "").join("\n"),
    technique.key_details,
    technique.common_mistakes,
    tags.join(" "),
  ].join("\n");
  run("INSERT INTO technique_search (technique_id, name, body) VALUES (?, ?, ?)", [technique.id, technique.name, body]);
}

export function reindexClass(id: string) {
  const row = get<{
    id: string;
    title: string;
    description: string;
    objectives: string;
    notes: string;
    warmup_notes: string;
    reflections: string;
  }>(
    `SELECT id, title, description, objectives, notes, warmup_notes, reflections FROM classes WHERE id = ?`,
    [id],
  );
  run("DELETE FROM class_search WHERE class_id = ?", [id]);
  if (!row) return;
  const techniqueNames = all<{ name: string }>(
    `SELECT t.name FROM class_techniques ct
     JOIN techniques t ON t.id = ct.technique_id
     WHERE ct.class_id = ?
     ORDER BY ct.sort_order`,
    [id],
  ).map((technique) => technique.name);
  const instructors = all<{ label: string }>("SELECT label FROM class_instructors WHERE class_id = ?", [id]).map((instructor) => instructor.label);
  const body = [row.description, row.objectives, row.notes, row.warmup_notes, row.reflections, techniqueNames.join("\n"), instructors.join("\n")].join("\n");
  run("INSERT INTO class_search (class_id, title, body) VALUES (?, ?, ?)", [row.id, row.title, body]);
}

export function reindexClassesForTechnique(techniqueId: string) {
  const classes = all<{ class_id: string }>("SELECT class_id FROM class_techniques WHERE technique_id = ?", [techniqueId]);
  for (const row of classes) reindexClass(row.class_id);
}
