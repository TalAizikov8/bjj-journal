import Link from "next/link";
import { clearExamplesAction } from "@/lib/actions/content";
import { readerContext, canWrite } from "@/lib/guard";
import { formatClassDate, greeting } from "@/lib/format";
import { one } from "@/lib/query";
import { dashboardData } from "@/lib/services/dashboard";
import { exampleCounts } from "@/lib/services/examples";
import { labelFor } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { user, settings } = await readerContext();
  const notice = one((await searchParams).notice);
  const data = dashboardData(user);
  const examples = exampleCounts();
  const hello = user ? `${greeting(settings.timezone)}, ${user.name.split(" ")[0]}` : greeting(settings.timezone);

  return (
    <div className="stack">
      {notice === "forbidden" ? <div className="banner">That area is for the administrator.</div> : null}
      {examples.techniques > 0 ? (
        <div className="banner">
          <strong>Example library is loaded.</strong>
          <p>These classes and techniques are marked Example so you can see how one technique is reused. Clear them when you want only your own notes.</p>
          {user?.role === "admin" ? (
            <form action={async () => { "use server"; await clearExamplesAction(); }}><button className="btn btn-small" type="submit">Clear examples</button></form>
          ) : null}
        </div>
      ) : null}
      <header className="page-head">
        <div>
          <div className="kicker">{formatClassDate(data.today, settings.dateFormat)}</div>
          <h1>{hello}</h1>
          <p className="lead">{settings.tagline}</p>
        </div>
        {canWrite(user) ? (
          <div className="row">
            <Link className="btn btn-primary" href={`/classes/new?date=${data.today}`}>New class</Link>
            <Link className="btn" href="/techniques/new">New technique</Link>
          </div>
        ) : null}
      </header>
      <section className="stat-grid">
        <article className="stat"><span>Techniques</span><b>{data.counts.techniques}</b></article>
        <article className="stat"><span>Classes</span><b>{data.counts.classes}</b></article>
        <article className="stat"><span>Videos</span><b>{data.counts.videos}</b></article>
        <article className="stat"><span>Systems</span><b>{data.counts.systems}</b></article>
      </section>
      <div className="grid-2">
        <section className="stack">
          <h2>Coming up</h2>
          {data.upcoming.length === 0 ? <div className="card empty"><p>No planned classes ahead. The next session can be added before you teach it.</p></div> : data.upcoming.map((item) => (
            <Link key={item.id} className="class-card" href={`/classes/${item.id}`}>
              <span className="chip chip-gold">Planned</span>
              <h3>{item.title}</h3>
              <p className="meta">{formatClassDate(item.class_date, settings.dateFormat)} · {labelFor(settings.classTypes, item.class_type)}{item.start_time ? ` · ${item.start_time}` : ""}</p>
            </Link>
          ))}
          <h2>Recent classes</h2>
          {data.recentClasses.length === 0 ? <div className="card empty"><p>When you record a class, it will show here with the techniques you taught.</p><Link className="btn btn-primary" href="/classes">Open the calendar</Link></div> : data.recentClasses.map((item) => (
            <Link key={item.id} className="class-card" href={`/classes/${item.id}`}>
              <span className={item.status === "cancelled" ? "chip chip-danger" : "chip"}>{item.status}</span>
              <h3>{item.title}</h3>
              <p className="meta">{formatClassDate(item.class_date, settings.dateFormat)}</p>
            </Link>
          ))}
        </section>
        <section className="stack">
          <h2>Recently added</h2>
          {data.recentTechniques.length === 0 ? <div className="card empty"><p>The library is empty. Add a technique once, then attach it to any class.</p></div> : data.recentTechniques.map((item) => (
            <Link key={item.id} className="card card-link" href={`/techniques/${item.slug}`}>
              <strong>{item.name}</strong>
              <p className="meta">{item.summary}</p>
            </Link>
          ))}
          {data.taughtOften.length ? (
            <div className="card">
              <div className="kicker">Taught most often</div>
              {data.taughtOften.map((item) => (
                <p key={item.id}><Link href={`/techniques/${item.slug}`}>{item.name}</Link> <span className="meta">· {item.taught} {item.taught === 1 ? "class" : "classes"}</span></p>
              ))}
            </div>
          ) : null}
          {data.quiet.length ? (
            <div className="card">
              <div className="kicker">Not taught in 60 days</div>
              {data.quiet.map((item) => (
                <p key={item.id}><Link href={`/techniques/${item.slug}`}>{item.name}</Link> <span className="meta">· {item.last_taught || "not yet"}</span></p>
              ))}
            </div>
          ) : null}
        </section>
      </div>
      <section>
        <div className="spread"><h2>Systems</h2><Link href="/systems">Browse all</Link></div>
        <div className="system-grid" style={{ marginTop: 12 }}>
          {data.systems.map((system) => (
            <Link key={system.id} className="system-card" href={`/systems/${system.slug}`}>
              <div className="kicker">{system.count} techniques</div>
              <h3>{system.name}</h3>
              <p className="meta">{system.description}</p>
              {system.children.length ? <p className="meta">{system.children.slice(0, 6).join(" · ")}{system.children.length > 6 ? " · …" : ""}</p> : null}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
