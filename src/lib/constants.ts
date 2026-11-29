import type { RelationType, VideoType } from "./types";

export const RELATION_TYPES: {
  value: RelationType;
  editor: string;
  outgoing: string;
  incoming: string;
}[] = [
  {
    value: "variation_of",
    editor: "is a variation of",
    outgoing: "Variation of",
    incoming: "Variations",
  },
  {
    value: "setup_for",
    editor: "sets up",
    outgoing: "Sets up",
    incoming: "Set up by",
  },
  {
    value: "follow_up_to",
    editor: "is a follow-up to",
    outgoing: "Follow-up to",
    incoming: "Followed by",
  },
  {
    value: "counter_to",
    editor: "is a counter to",
    outgoing: "Counter to",
    incoming: "Countered by",
  },
  {
    value: "defence_against",
    editor: "is a defence against",
    outgoing: "Defence against",
    incoming: "Defended by",
  },
  {
    value: "escape_from",
    editor: "is an escape from",
    outgoing: "Escape from",
    incoming: "Escapes",
  },
  {
    value: "prerequisite",
    editor: "requires first",
    outgoing: "Prerequisites",
    incoming: "Prerequisite for",
  },
  {
    value: "related",
    editor: "is related to",
    outgoing: "Related",
    incoming: "Related",
  },
];

export const VIDEO_TYPES: { value: VideoType; label: string }[] = [
  { value: "main", label: "Main demonstration" },
  { value: "alternate", label: "Alternate angle" },
  { value: "detail", label: "Detail" },
  { value: "variation", label: "Variation" },
  { value: "troubleshooting", label: "Troubleshooting" },
];

export const PAGE_SIZE = 24;

export function relationMeta(value: string) {
  return RELATION_TYPES.find((item) => item.value === value) ?? RELATION_TYPES[RELATION_TYPES.length - 1];
}
