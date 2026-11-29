import { many, one, pageNumber } from "./query";
import type { CatalogueFilters } from "./services/catalogue";
import type { PublicSettings, SortKey } from "./types";

const SORTS: SortKey[] = ["recent", "updated", "alpha", "taught", "oldest_taught", "frequent"];

export function techniqueFilters(
  params: Record<string, string | string[] | undefined>,
  settings: PublicSettings,
): CatalogueFilters {
  const sort = one(params.sort) as SortKey;
  return {
    q: one(params.q),
    systemIds: many(params.system),
    categoryIds: many(params.category),
    gi: many(params.gi),
    types: many(params.type),
    difficulties: many(params.difficulty),
    tagIds: many(params.tag),
    statuses: many(params.status),
    taughtFrom: one(params.from),
    taughtTo: one(params.to),
    classType: one(params.classType),
    sort: SORTS.includes(sort) ? sort : settings.defaultSort,
    page: pageNumber(params.page),
  };
}
