import Link from "next/link";
import { importAction, retryCleanupAction } from "@/lib/actions/admin";
import { clearExamplesAction, loadExamplesAction } from "@/lib/actions/content";
import { adminContext } from "@/lib/guard";
import { exampleCounts } from "@/lib/services/examples";
import { listPendingDeletions } from "@/lib/storage";
import { DataTools } from "@/components/data-tools";

export const dynamic = "force-dynamic";

export default async function DataPage() {
  await adminContext();
  const examples = exampleCounts();
  const pending = listPendingDeletions();
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Data</div>
          <h1>Export, import, examples</h1>
          <p className="lead">The export is the records. Copy the uploads folder as well if you want the videos. Import adds missing records and does not overwrite ones that already exist.</p>
        </div>
      </header>
      <Link href="/admin">Back to settings</Link>
      <section className="card stack">
        <h2>Export</h2>
        <a className="btn btn-primary" href="/api/export">Download journal JSON</a>
        <p className="help">Stop the server and copy <code>data/app.db</code> plus <code>data/uploads</code> for a full file backup. The JSON file alone is not a video backup.</p>
      </section>
      <DataTools importAction={importAction} />
      <section className="card stack">
        <h2>Example library</h2>
        <p>{examples.techniques} example techniques and {examples.classes} example classes are in the journal.</p>
        <div className="row">
          <form action={async () => { "use server"; await loadExamplesAction(); }}><button className="btn" type="submit">Load examples</button></form>
          <form action={async () => { "use server"; await clearExamplesAction(); }}><button className="btn btn-danger" type="submit">Remove examples</button></form>
        </div>
      </section>
      <section className="card stack">
        <h2>File cleanup</h2>
        {pending.length === 0 ? <p className="meta">No files are waiting to be removed.</p> : pending.map((item) => <p key={item.id}>{item.storage_key} {item.error}</p>)}
        <form action={async () => { "use server"; await retryCleanupAction(); }}><button className="btn btn-small" type="submit">Retry cleanup</button></form>
      </section>
    </div>
  );
}
