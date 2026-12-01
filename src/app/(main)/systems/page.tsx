import Link from "next/link";
import { readerContext } from "@/lib/guard";
import { listSystems, systemTechniqueCount } from "@/lib/services/taxonomy";

export const dynamic = "force-dynamic";

export default async function SystemsPage() {
  const { user } = await readerContext();
  const publishedOnly = !user || user.role === "viewer";
  const allSystems = listSystems();
  const systems = allSystems.filter((system) => !system.parent_id);
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Browse systems</div>
          <h1>Positions, not copies</h1>
          <p className="lead">Every shelf is a system inside a system. Guard holds Closed guard. Passing can hold Outside passing, and that can hold Throw-by. A system shows the techniques that call it home. Show all when you want the ones filed around it too.</p>
        </div>
      </header>
      <div className="system-grid">
        {systems.map((system) => {
          const children = allSystems.filter((child) => child.parent_id === system.id);
          return (
            <article key={system.id} className="system-card stack">
              <Link href={`/systems/${system.slug}`}>
                <div className="kicker">{systemTechniqueCount(system.id, publishedOnly)} techniques</div>
                <h3>{system.name}</h3>
                <p className="meta">{system.description}</p>
              </Link>
              {children.length ? (
                <div className="row">
                  {children.map((child) => (
                    <Link key={child.id} className="chip" href={`/systems/${child.slug}`}>
                      {child.name} · {systemTechniqueCount(child.id, publishedOnly)}
                    </Link>
                  ))}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
