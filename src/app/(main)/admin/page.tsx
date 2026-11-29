import Link from "next/link";
import { saveSettingsAction } from "@/lib/actions/admin";
import { adminContext } from "@/lib/guard";
import { getSettings, storageStatus } from "@/lib/settings";
import { SettingsForm } from "@/components/settings-form";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await adminContext();
  const settings = getSettings();
  const storage = storageStatus();
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Admin / Settings</div>
          <h1>{settings.siteName}</h1>
          <p className="lead">The journal’s name, calendar, and who can read it. Secrets stay in the environment file, not here.</p>
        </div>
      </header>
      <div className="row">
        <Link className="chip chip-gold" href="/admin">General</Link>
        <Link className="chip" href="/admin/taxonomy">Systems & tags</Link>
        <Link className="chip" href="/admin/users">People</Link>
        <Link className="chip" href="/admin/data">Data</Link>
        <Link className="chip" href="/admin/audit">Audit</Link>
      </div>
      <section className="card">
        <div className="kicker">Media storage</div>
        <p>{storage.detail}</p>
        <p className="meta">Provider: {storage.provider}. Ready: {storage.ready ? "yes" : "no"}.</p>
      </section>
      <SettingsForm action={saveSettingsAction} settings={settings} />
    </div>
  );
}
