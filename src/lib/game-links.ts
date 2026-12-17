import { all, placeholders } from "./db";
import type { Actor } from "./types";
import type { Game } from "./games";

export type LinkedTechnique = { slug: string; name: string; videoId: string | null };
export type LinkedShelf = { slug: string; name: string };
export type LinkedClass = { id: string; title: string; classDate: string };

function publishedOnly(actor: Actor | null) {
  return !actor || actor.role === "viewer";
}

/** Techniques a game trains that exist and are visible to this reader, in the game's order, with a highlight video if there is one. */
export function gameTechniques(game: Game, actor: Actor | null): LinkedTechnique[] {
  if (!game.techniques.length) return [];
  const rows = all<{ id: string; slug: string; name: string; status: string }>(
    `SELECT id, slug, name, status FROM techniques WHERE slug IN (${placeholders(game.techniques.length)})`,
    game.techniques,
  );
  const visible = rows.filter((row) => row.status === "published" || !publishedOnly(actor));
  const videos = visible.length
    ? all<{ id: string; technique_id: string }>(
        `SELECT id, technique_id FROM technique_videos WHERE upload_status = 'ready' AND technique_id IN (${placeholders(visible.length)})
         ORDER BY is_primary DESC, sort_order ASC`,
        visible.map((row) => row.id),
      )
    : [];
  return game.techniques.flatMap((slug) => {
    const row = visible.find((item) => item.slug === slug);
    if (!row) return [];
    return [{ slug: row.slug, name: row.name, videoId: videos.find((video) => video.technique_id === row.id)?.id ?? null }];
  });
}

export function gameShelves(game: Game): LinkedShelf[] {
  if (!game.shelves.length) return [];
  const slugs = game.shelves.map((shelf) => shelf.slug);
  const rows = all<{ slug: string; name: string }>(
    `SELECT slug, name FROM systems WHERE status = 'active' AND slug IN (${placeholders(slugs.length)})`,
    slugs,
  );
  return slugs.flatMap((slug) => rows.filter((row) => row.slug === slug));
}

export function gameClasses(game: Game, actor: Actor | null): LinkedClass[] {
  if (!game.classes?.length) return [];
  const rows = all<{ id: string; title: string; class_date: string; archived: number }>(
    `SELECT id, title, class_date, archived FROM classes WHERE id IN (${placeholders(game.classes.length)})`,
    game.classes,
  );
  const writer = Boolean(actor && actor.role !== "viewer");
  return rows
    .filter((row) => !row.archived || writer)
    .sort((a, b) => a.class_date.localeCompare(b.class_date))
    .map((row) => ({ id: row.id, title: row.title, classDate: row.class_date }));
}
