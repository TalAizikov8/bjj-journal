import Link from "next/link";
import { readerContext } from "@/lib/guard";
import { listCategories, listSystems, systemTechniqueCount } from "@/lib/services/taxonomy";

export const dynamic = "force-dynamic";

export default async function SystemsPage() {
  const { user } = await readerContext();
  const publishedOnly = !user || user.role === "viewer";
  const systems = listSystems().filter((system) => !system.parent_id);
  const categories = listCategories();
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Browse systems</div>
          <h1>Positions, not copies</h1>
          <p className="lead">A technique filed in two systems is still one record. Rename the shelves any time from Admin.</p>
        </div>
      </header>
      <div className="system-grid">
        {systems.map((system) => (
          <Link key={system.id} href={`/systems/${system.slug}`} className="system-card">
            <div className="kicker">{systemTechniqueCount(system.id, publishedOnly)} techniques</div>
            <h3>{system.name}</h3>
            <p className="meta">{system.description}</p>
            <p className="meta">{categories.filter((category) => category.system_id === system.id).slice(0, 4).map((category) => category.name).join(" · ")}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
