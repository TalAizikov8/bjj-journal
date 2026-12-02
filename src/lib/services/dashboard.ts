import { all, countOf } from "../db";
import { addDays, todayIso } from "../format";
import { getSettings } from "../settings";
import { listSystems, systemTechniqueCount } from "./taxonomy";
import type { Actor } from "../types";

function publishedOnly(actor: Actor | null) {
  return !actor || actor.role === "viewer";
}

export function dashboardData(actor: Actor | null) {
  const settings = getSettings();
  const today = todayIso(settings.timezone);
  const publicOnly = publishedOnly(actor);
  const techniqueWhere = publicOnly ? "status = 'published'" : "status != 'archived'";
  const counts = {
    techniques: countOf(`SELECT COUNT(*) AS total FROM techniques WHERE ${techniqueWhere}`),
    classes: countOf("SELECT COUNT(*) AS total FROM classes WHERE archived = 0"),
    videos: countOf(
      `SELECT COUNT(*) AS total FROM technique_videos v
       JOIN techniques t ON t.id = v.technique_id
       WHERE v.upload_status = 'ready' AND ${publicOnly ? "t.status = 'published'" : "t.status != 'archived'"}`,
    ),
    systems: countOf("SELECT COUNT(*) AS total FROM systems WHERE status = 'active' AND parent_id IS NULL"),
  };
  const upcoming = all<{ id: string; title: string; class_date: string; class_type: string; status: string; start_time: string | null }>(
    `SELECT id, title, class_date, class_type, status, start_time FROM classes
     WHERE archived = 0 AND status = 'planned' AND class_date >= ?
     ORDER BY class_date ASC, start_time ASC LIMIT 4`,
    [today],
  );
  const recentClasses = all<{ id: string; title: string; class_date: string; class_type: string; status: string }>(
    `SELECT id, title, class_date, class_type, status FROM classes
     WHERE archived = 0 AND status != 'planned'
     ORDER BY class_date DESC LIMIT 5`,
    [],
  );
  const recentTechniques = all<{ id: string; name: string; slug: string; summary: string; updated_at: string; status: string }>(
    `SELECT id, name, slug, summary, updated_at, status FROM techniques
     WHERE ${techniqueWhere}
     ORDER BY created_at DESC LIMIT 6`,
  );
  const allSystems = listSystems();
  const systems = allSystems
    .filter((system) => !system.parent_id)
    .map((system) => ({
      ...system,
      count: systemTechniqueCount(system.id, publicOnly),
      children: allSystems.filter((child) => child.parent_id === system.id).map((child) => child.name),
    }));
  const classCount = counts.classes;
  const monthStart = `${today.slice(0, 7)}-01`;
  const taughtOften = classCount
    ? all<{ id: string; name: string; slug: string; taught: number }>(
        `SELECT t.id, t.name, t.slug, COUNT(*) AS taught
         FROM class_techniques ct
         JOIN classes c ON c.id = ct.class_id AND c.archived = 0
         JOIN techniques t ON t.id = ct.technique_id
         WHERE ct.is_concept = 0 AND ${publicOnly ? "t.status = 'published'" : "t.status != 'archived'"}
         GROUP BY t.id
         ORDER BY taught DESC, t.name COLLATE NOCASE
         LIMIT 5`,
      )
    : [];
  const quiet = classCount
    ? all<{ id: string; name: string; slug: string; last_taught: string | null }>(
        `SELECT t.id, t.name, t.slug, MAX(c.class_date) AS last_taught
         FROM techniques t
         LEFT JOIN class_techniques ct ON ct.technique_id = t.id AND ct.is_concept = 0
         LEFT JOIN classes c ON c.id = ct.class_id AND c.archived = 0
         WHERE ${publicOnly ? "t.status = 'published'" : "t.status != 'archived'"}
         GROUP BY t.id
         HAVING last_taught IS NULL OR last_taught < ?
         ORDER BY last_taught IS NOT NULL, last_taught ASC, t.name COLLATE NOCASE
         LIMIT 5`,
        [addDays(today, -60)],
      )
    : [];
  const monthSystems = classCount
    ? all<{ name: string; total: number }>(
        `SELECT s.name, COUNT(DISTINCT t.id) AS total
         FROM classes c
         JOIN class_techniques ct ON ct.class_id = c.id
         JOIN techniques t ON t.id = ct.technique_id
         JOIN technique_systems ts ON ts.technique_id = t.id
         JOIN systems s ON s.id = ts.system_id
         WHERE c.archived = 0 AND ct.is_concept = 0 AND c.class_date >= ? AND c.class_date <= ?
         GROUP BY s.id
         ORDER BY total DESC
         LIMIT 4`,
        [monthStart, today],
      )
    : [];
  return { today, counts, upcoming, recentClasses, recentTechniques, systems, taughtOften, quiet, monthSystems };
}
