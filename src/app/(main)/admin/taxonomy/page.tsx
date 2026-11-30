import Link from "next/link";
import { archiveCategoryAction, archiveSystemAction, createCategoryAction, createSystemAction, deleteCategoryAction, deleteSystemAction, deleteTagAction, updateCategoryAction, updateSystemAction, updateTagAction } from "@/lib/actions/admin";
import { adminContext } from "@/lib/guard";
import { one } from "@/lib/query";
import { ancestorSystems, categoryImpact, listCategories, listSystems, listTags, orderedSystems, systemImpact, systemTrail, type CategoryRow, type SystemRow } from "@/lib/services/taxonomy";

export const dynamic = "force-dynamic";

export default async function TaxonomyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await adminContext();
  const systemId = one((await searchParams).system);
  const systems = listSystems({ includeArchived: true });
  const categories = listCategories({ includeArchived: true });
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
          <h1>{current ? current.name : "Systems, categories, tags"}</h1>
          <p className="lead">{current ? "The systems inside this one are one level down. Open one to go further." : "These are the top-level systems. Open one to see the systems inside it."}</p>
        </div>
      </header>
      <div className="row">
        <Link className="chip" href="/admin">Settings</Link>
        <Link className="chip" href="/admin/taxonomy">Systems</Link>
        {ancestors.map((system) => <Link key={system.id} className="chip" href={`/admin/taxonomy?system=${system.id}`}>{system.name}</Link>)}
      </div>
      {current ? <SystemEditor system={current} systems={systems} categories={categories} /> : null}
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
                <div className="kicker">{impact.children} inside · {impact.categories} categories</div>
                <h3>{system.name}</h3>
                <p className="meta">{system.description}</p>
                <p className="meta">{impact.techniques} techniques{system.status === "archived" ? " · archived" : ""}</p>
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

function nestedIds(systemId: string, systems: SystemRow[]) {
  const blocked = new Set<string>([systemId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const system of systems) {
      if (system.parent_id && blocked.has(system.parent_id) && !blocked.has(system.id)) {
        blocked.add(system.id);
        grew = true;
      }
    }
  }
  return blocked;
}

function SystemEditor({
  system,
  systems,
  categories,
}: {
  system: SystemRow;
  systems: SystemRow[];
  categories: CategoryRow[];
}) {
  const impact = systemImpact(system.id);
  const ownCategories = categories.filter((category) => category.system_id === system.id);
  const blocked = nestedIds(system.id, systems);
  const parents = orderedSystems(systems).filter((item) => !blocked.has(item.id));
  return (
    <section className="card stack">
      <form className="form-grid" action={async (formData) => { "use server"; await updateSystemAction(formData); }}>
        <input type="hidden" name="id" value={system.id} />
        <input className="input" name="name" defaultValue={system.name} aria-label="System name" />
        <input className="input" name="description" defaultValue={system.description} aria-label="System description" />
        <label className="field">
          <span>Inside</span>
          <select className="select" name="parentId" defaultValue={system.parent_id || ""} aria-label={`Where ${system.name} sits`}>
            <option value="">Top level</option>
            {parents.map((item) => <option key={item.id} value={item.id}>{systemTrail(systems, item.id)}</option>)}
          </select>
        </label>
        <button className="btn btn-small" type="submit">Save system</button>
      </form>
      <p className="meta">{impact.techniques} technique links · {impact.categories} categories · {impact.children} nested systems · {system.status}</p>
      <div className="row">
        <form action={async () => { "use server"; await archiveSystemAction(system.id, system.status !== "archived"); }}><button className="btn btn-small" type="submit">{system.status === "archived" ? "Restore" : "Archive"}</button></form>
        <form action={async () => { "use server"; await deleteSystemAction(system.id); }}><button className="btn btn-danger btn-small" type="submit">Delete</button></form>
      </div>
      {ownCategories.map((category) => {
        const childImpact = categoryImpact(category.id);
        return (
          <div key={category.id} className="row">
            <form className="row" action={async (formData) => { "use server"; await updateCategoryAction(formData); }}>
              <input type="hidden" name="id" value={category.id} />
              <input type="hidden" name="systemId" value={category.system_id} />
              <input className="input" name="name" defaultValue={category.name} aria-label={`Category ${category.name}`} />
              <button className="btn btn-small" type="submit">Save</button>
            </form>
            <span className="meta">{childImpact.techniques} techniques</span>
            <form action={async () => { "use server"; await archiveCategoryAction(category.id, category.status !== "archived"); }}><button className="btn btn-ghost btn-small" type="submit">{category.status === "archived" ? "Restore" : "Archive"}</button></form>
            <form action={async () => { "use server"; await deleteCategoryAction(category.id); }}><button className="btn btn-ghost btn-small" type="submit">Delete</button></form>
          </div>
        );
      })}
      <form className="row" action={async (formData) => { "use server"; await createCategoryAction(formData); }}>
        <input type="hidden" name="systemId" value={system.id} />
        <input className="input" name="name" placeholder="New category" aria-label={`New category in ${system.name}`} />
        <button className="btn btn-small" type="submit">Add category</button>
      </form>
    </section>
  );
}
