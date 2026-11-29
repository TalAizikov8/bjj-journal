import Link from "next/link";
import { adminContext } from "@/lib/guard";
import { formatTimestamp } from "@/lib/format";
import { pageNumber, one } from "@/lib/query";
import { getSettings } from "@/lib/settings";
import { listAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await adminContext();
  const settings = getSettings();
  const page = pageNumber(one((await searchParams).page));
  const log = listAudit(page);
  const pages = Math.max(1, Math.ceil(log.total / 40));
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Audit</div>
          <h1>What changed</h1>
        </div>
      </header>
      <Link href="/admin">Back to settings</Link>
      <table className="table">
        <thead><tr><th>When</th><th>Who</th><th>What</th></tr></thead>
        <tbody>
          {log.rows.map((row) => (
            <tr key={row.id}>
              <td>{formatTimestamp(row.created_at, settings.timezone)}</td>
              <td>{row.actor_name || "System"}</td>
              <td>{row.summary}<div className="meta">{row.action}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row">
        {page > 1 ? <Link href={`/admin/audit?page=${page - 1}`}>Previous</Link> : null}
        <span className="meta">Page {page} of {pages}</span>
        {page < pages ? <Link href={`/admin/audit?page=${page + 1}`}>Next</Link> : null}
      </div>
    </div>
  );
}
