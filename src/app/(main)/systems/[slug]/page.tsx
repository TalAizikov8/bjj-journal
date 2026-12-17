import Link from "next/link";
import { notFound } from "next/navigation";
import { readerContext } from "@/lib/guard";
import { searchTechniques } from "@/lib/services/catalogue";
import { ancestorSystems, findSystemBySlug, listSystems, systemFamilyIds, systemTechniqueCount } from "@/lib/services/taxonomy";
import { labelFor } from "@/lib/settings";
import { GameLinks } from "@/components/game-links";
import { gamesForShelf } from "@/lib/games";

export const dynamic = "force-dynamic";

export default async function SystemPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ all?: string }>;
}) {
  const { user, settings } = await readerContext();
  const publishedOnly = !user || user.role === "viewer";
  const { slug } = await params;
  const { all } = await searchParams;
  const showAll = all === "1";
  const system = findSystemBySlug(slug);
  if (!system || (system.status !== "active" && (!user || user.role === "viewer"))) notFound();
  const allSystems = listSystems();
  const ancestors = ancestorSystems(system.id).filter((item) => item.status === "active");
  const children = allSystems.filter((item) => item.parent_id === system.id);
  const home = searchTechniques(user, { systemIds: [system.id], homeOnly: true, orderSystemIds: [system.id], pageSize: 60 });
  const filed = searchTechniques(user, { systemIds: [system.id], orderSystemIds: systemFamilyIds(system.id), pageSize: 60 });
  const result = showAll ? filed : home;
  const others = filed.total - home.total;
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
                    <div className="kicker">{systemTechniqueCount(child.id, publishedOnly)} techniques</div>
                    <h3>{child.name}</h3>
                    <p className="meta">{child.description}</p>
                  </Link>
                  {nested.length ? (
                    <div className="row">
                      {nested.map((item) => (
                        <Link key={item.id} className="chip" href={`/systems/${item.slug}`}>
                          {item.name} · {systemTechniqueCount(item.id, publishedOnly)}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
      <GameLinks games={gamesForShelf(system.slug)} title={`Ecological games for ${system.name}`} />
      <section className="stack">
        <div className="spread">
          <div>
            <div className="kicker">{showAll ? "All techniques" : "Home"}</div>
            <p className="meta">{showAll ? "Linked to this system, or to a system inside it." : "These techniques call this system home."}</p>
          </div>
          {others > 0 ? (
            <Link className="btn btn-small" href={showAll ? `/systems/${system.slug}` : `/systems/${system.slug}?all=1`}>
              {showAll ? "Only home" : `Show all ${filed.total}`}
            </Link>
          ) : null}
        </div>
        {result.items.length === 0 ? (
          <div className="card empty">
            <p>
              {showAll
                ? "Nothing is filed here yet."
                : others > 0
                  ? "Nothing calls this system home. Other techniques are filed in the systems inside it."
                  : "Nothing calls this system home yet. Edit a technique and choose this system as its home."}
            </p>
          </div>
        ) : (
          <div className="tech-grid">
            {result.items.map((item) => (
              <Link key={item.id} href={`/techniques/${item.slug}?system=${system.slug}${showAll ? "&all=1" : ""}`} className="tech-card">
                <span className="chip">{labelFor(settings.giOptions, item.giStatus)}</span>
                <h3>{item.position ? <span className="series-num-inline">{item.position}.</span> : null}{item.name}</h3>
                <p>{item.summary}</p>
                <p className="meta">{item.systemName || "Unfiled"}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
