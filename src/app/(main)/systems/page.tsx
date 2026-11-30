import Link from "next/link";
import { readerContext } from "@/lib/guard";
import { listCategories, listSystems, systemTechniqueCount } from "@/lib/services/taxonomy";

export const dynamic = "force-dynamic";

export default async function SystemsPage() {
  const { user } = await readerContext();
  const publishedOnly = !user || user.role === "viewer";
  const allSystems = listSystems();
  const systems = allSystems.filter((system) => !system.parent_id);
  const categories = listCategories();
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Browse systems</div>
          <h1>Positions, not copies</h1>
          <p className="lead">A system can sit inside another. Passing can hold Outside passing, and that can hold Throw-by. A technique filed in two places is still one record.</p>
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
                <p className="meta">{categories.filter((category) => category.system_id === system.id).slice(0, 4).map((category) => category.name).join(" · ")}</p>
              </Link>
              {children.length ? (
                <div className="row">
                  {children.map((child) => <Link key={child.id} className="chip" href={`/systems/${child.slug}`}>{child.name}</Link>)}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
