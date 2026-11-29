export type Role = "admin" | "editor" | "viewer";

export type Actor = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
};

export type TechniqueStatus = "draft" | "published" | "archived";
export type ClassStatus = "planned" | "completed" | "cancelled";
export type GiStatus = "gi" | "nogi" | "both";

export type LabeledValue = {
  value: string;
  label: string;
};

export type Step = {
  id: string;
  text: string;
};

export type TimestampNote = {
  seconds: number;
  note: string;
};

export type RelationType =
  | "variation_of"
  | "setup_for"
  | "follow_up_to"
  | "counter_to"
  | "defence_against"
  | "escape_from"
  | "prerequisite"
  | "related";

export type VideoType = "main" | "alternate" | "detail" | "variation" | "troubleshooting";

export type SortKey = "recent" | "updated" | "alpha" | "taught" | "oldest_taught" | "frequent";

export type ActionResult<T = undefined> = {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  code?: string;
  message?: string;
  data?: T;
};

export type PublicSettings = {
  siteName: string;
  tagline: string;
  description: string;
  timezone: string;
  dateFormat: "dmy" | "mdy";
  weekStartsOn: "monday" | "sunday";
  theme: "dark" | "light" | "system";
  accent: "gold" | "moss" | "clay" | "steel";
  density: "comfortable" | "compact";
  defaultLanding: "dashboard" | "classes" | "techniques";
  browsePolicy: "private" | "public";
  defaultClassStatus: ClassStatus;
  defaultClassType: string;
  defaultDurationMinutes: number;
  defaultInstructorId: string;
  defaultTechniqueStatus: TechniqueStatus;
  defaultDifficulty: string;
  defaultGiStatus: GiStatus;
  defaultSort: SortKey;
  draftsInSearch: boolean;
  maxVideoUploadMb: number;
  maxImageUploadMb: number;
  videoVisibility: "private" | "signed";
  uploadHelp: string;
  classTypes: LabeledValue[];
  techniqueTypes: LabeledValue[];
  difficulties: LabeledValue[];
  giOptions: LabeledValue[];
};
