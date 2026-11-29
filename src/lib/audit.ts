import { all, run } from "./db";
import { newId, nowIso } from "./slug";

export function audit(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string,
  metadata: Record<string, unknown> = {},
) {
  run(
    `INSERT INTO audit_log (id, actor_id, action, entity_type, entity_id, summary, metadata, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [newId("aud"), actorId, action, entityType, entityId, summary, JSON.stringify(metadata), nowIso()],
  );
}

export function listAudit(page: number, pageSize = 40) {
  const total = all<{ total: number }>("SELECT COUNT(*) AS total FROM audit_log")[0]?.total ?? 0;
  const rows = all<{
    id: string;
    actor_id: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    summary: string;
    created_at: string;
    actor_name: string | null;
  }>(
    `SELECT a.id, a.actor_id, a.action, a.entity_type, a.entity_id, a.summary, a.created_at, u.name AS actor_name
     FROM audit_log a
     LEFT JOIN users u ON u.id = a.actor_id
     ORDER BY a.created_at DESC
     LIMIT ? OFFSET ?`,
    [pageSize, Math.max(0, page - 1) * pageSize],
  );
  return { total: Number(total), rows };
}
