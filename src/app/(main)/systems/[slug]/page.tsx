import Link from "next/link";
import { notFound } from "next/navigation";
import { readerContext } from "@/lib/guard";
import { searchTechniques } from "@/lib/services/catalogue";
import { ancestorSystems, findSystemBySlug, listSystems } from "@/lib/services/taxonomy";
import { labelFor } from "@/lib/settings";

export const dynamic = "force-dynamic";

export default async function SystemPage({ params }: { params: Promise<{ slug: string }> }) {
  const { user, settings } = await readerContext();
  const { slug } = await params;
  const system = findSystemBySlug(slug);
  if (!system || (system.status !== "active" && (!user || user.role === "viewer"))) notFound();
  const allSystems = listSystems();
  const ancestors = ancestorSystems(system.id).filter((item) => item.status === "active");
  const children = allSystems.filter((item) => item.parent_id === system.id);
  const result = searchTechniques(user, {
    systemIds: [system.id],
    pageSize: 60,
  });
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">System</div>
          <h1>{system.name}</h1>
          <p className="lead">{system.description}</p>
        </div>
      </header>
      <div className="row">
        <Link className="chip" href="/systems">Systems</Link>
        {ancestors.map((item) => <Link key={item.id} className="chip" href={`/systems/${item.slug}`}>{item.name}</Link>)}
      </div>
      {children.length ? (
        <section className="stack">
          <div className="kicker">Inside {system.name}</div>
          <div className="system-grid">
            {children.map((child) => {
              const nested = allSystems.filter((item) => item.parent_id === child.id);
              return (
                <article key={child.id} className="system-card stack">
                  <Link href={`/systems/${child.slug}`}>
                    <h3>{child.name}</h3>
                    <p className="meta">{child.description}</p>
                  </Link>
                  {nested.length ? <div className="row">{nested.map((item) => <Link key={item.id} className="chip" href={`/systems/${item.slug}`}>{item.name}</Link>)}</div> : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
      {result.items.length === 0 ? <div className="card empty"><p>Nothing is filed here yet. Edit a technique and tick this system, or one inside it.</p></div> : (
        <div className="tech-grid">
          {result.items.map((item) => (
            <Link key={item.id} href={`/techniques/${item.slug}`} className="tech-card">
              <span className="chip">{labelFor(settings.giOptions, item.giStatus)}</span>
              <h3>{item.name}</h3>
              <p>{item.summary}</p>
              <p className="meta">{item.systemName || "Unfiled"}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
