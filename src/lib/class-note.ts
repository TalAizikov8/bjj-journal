export type ClassNote = {
  heading: string;
  lead: string[];
  points: string[];
  body: string[];
};

/**
 * Splits a class note into its parts for display. A note written as a block is
 * "heading line / explanation / Coaching points: / • point ...". Any other note comes back
 * as plain paragraphs, so a one-line note typed in the editor still reads normally.
 */
export function parseClassNote(raw: string): ClassNote {
  const lines = raw.split("\n").map((line) => line.trim());
  const content = lines.filter(Boolean);
  const isBlock = content.length > 1 && /^(\d{1,2}:\d{2}|Extras)/.test(content[0]);
  if (!isBlock) return { heading: "", lead: [], points: [], body: content };
  const [heading, ...rest] = content;
  const lead: string[] = [];
  const points: string[] = [];
  for (const line of rest) {
    if (/^coaching points:?$/i.test(line)) continue;
    if (/^[•\-*]\s+/.test(line)) points.push(line.replace(/^[•\-*]\s+/, ""));
    else if (points.length) points[points.length - 1] += ` ${line}`;
    else lead.push(line);
  }
  return { heading, lead, points, body: [] };
}
