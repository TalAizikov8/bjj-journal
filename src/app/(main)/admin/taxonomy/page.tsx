import Link from "next/link";
import { archiveSystemAction, createSystemAction, deleteSystemAction, deleteTagAction, updateTagAction } from "@/lib/actions/admin";
import { adminContext } from "@/lib/guard";
import { one } from "@/lib/query";
import { SeriesOrderEditor } from "@/components/series-order-editor";
import { SystemEditorForm } from "@/components/system-editor-form";
import { ancestorSystems, listSystems, listTags, seriesTechniques, systemImpact, systemParentChoices, systemTechniqueCount, type SystemRow } from "@/lib/services/taxonomy";

export const dynamic = "force-dynamic";

export default async function TaxonomyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await adminContext();
  const systemId = one((await searchParams).system);
  const systems = listSystems({ includeArchived: true });
  const tags = listTags();
  const current = systems.find((system) => system.id === systemId) || null;
  const visible = current
    ? systems.filter((system) => system.parent_id === current.id)
    : systems.filter((system) => !system.parent_id || !systems.some((item) => item.id === system.parent_id));
  const ancestors = current ? ancestorSystems(current.id).filter((system) => systems.some((item) => item.id === system.id)) : [];
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Taxonomy</div>
          <h1>{current ? current.name : "Systems"}</h1>
          <p className="lead">{current ? `The shelves inside ${current.name}. Open one to go further, or add the next one here.` : "Every shelf is a system. Open Guard System and Closed guard is inside it. Open that, and you can put another system inside."}</p>
        </div>
      </header>
      <div className="row">
        <Link className="chip" href="/admin">Settings</Link>
        <Link className="chip" href="/admin/taxonomy">Systems</Link>
        {ancestors.map((system) => <Link key={system.id} className="chip" href={`/admin/taxonomy?system=${system.id}`}>{system.name}</Link>)}
      </div>
      {current ? <SystemEditor system={current} /> : null}
      {current ? <SeriesOrder system={current} /> : null}
      <form className="card row" action={async (formData) => { "use server"; await createSystemAction(formData); }}>
        {current ? <input type="hidden" name="parentId" value={current.id} /> : null}
        <input className="input" name="name" placeholder={current ? `New system inside ${current.name}` : "New top-level system"} required aria-label="New system" />
        <input className="input" name="description" placeholder="What belongs here" aria-label="Description" />
        <button className="btn btn-primary" type="submit">{current ? "Add inside" : "Add system"}</button>
      </form>
      {visible.length === 0 ? <div className="card empty"><p>{current ? "Nothing sits inside this system yet." : "No systems yet."}</p></div> : (
        <div className="system-grid">
          {visible.map((system) => {
            const impact = systemImpact(system.id);
            return (
              <Link key={system.id} href={`/admin/taxonomy?system=${system.id}`} className="system-card">
                <div className="kicker">{impact.children} inside</div>
                <h3>{system.name}</h3>
                <p className="meta">{system.description}</p>
                <p className="meta">{systemTechniqueCount(system.id, false)} techniques{system.status === "archived" ? " · archived" : ""}</p>
              </Link>
            );
          })}
        </div>
      )}
      {current ? null : (
        <section className="card stack">
          <h2>Tags</h2>
          {tags.map((tag) => (
            <form key={tag.id} className="row" action={async (formData) => { "use server"; await updateTagAction(formData); }}>
              <input type="hidden" name="id" value={tag.id} />
              <input className="input" name="name" defaultValue={tag.name} aria-label="Tag name" />
              <button className="btn btn-small" type="submit">Rename</button>
              <button className="btn btn-ghost btn-small" formAction={async () => { "use server"; await deleteTagAction(tag.id); }} type="submit">Delete</button>
            </form>
          ))}
          {tags.length === 0 ? <p className="meta">Tags appear when you type them on a technique.</p> : null}
        </section>
      )}
    </div>
  );
}

function SystemEditor({ system }: { system: SystemRow }) {
  const impact = systemImpact(system.id);
  const parents = systemParentChoices(system.id);
  return (
    <section className="card stack">
      <SystemEditorForm
        key={system.id}
        systemId={system.id}
        name={system.name}
        description={system.description}
        parentId={system.parent_id}
        parents={parents}
      />
      <p className="meta">{systemTechniqueCount(system.id, false)} techniques, counting everything inside · {impact.children} systems directly inside · {system.status}</p>
      <div className="row">
        <form action={async () => { "use server"; await archiveSystemAction(system.id, system.status !== "archived"); }}><button className="btn btn-small" type="submit">{system.status === "archived" ? "Restore" : "Archive"}</button></form>
        <form action={async () => { "use server"; await deleteSystemAction(system.id); }}><button className="btn btn-danger btn-small" type="submit">Delete</button></form>
      </div>
    </section>
  );
}

function SeriesOrder({ system }: { system: SystemRow }) {
  const items = seriesTechniques(system.id);
  if (!items.length) return null;
  return <SeriesOrderEditor key={`${system.id}:${items.map((item) => `${item.id}.${item.position ?? ""}`).join(",")}`} systemId={system.id} systemName={system.name} items={items} />;
}
