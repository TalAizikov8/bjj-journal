import Link from "next/link";
import { archiveCategoryAction, archiveSystemAction, createCategoryAction, createSystemAction, deleteCategoryAction, deleteSystemAction, deleteTagAction, updateCategoryAction, updateSystemAction, updateTagAction } from "@/lib/actions/admin";
import { adminContext } from "@/lib/guard";
import { categoryImpact, listCategories, listSystems, listTags, systemImpact } from "@/lib/services/taxonomy";

export const dynamic = "force-dynamic";

export default async function TaxonomyPage() {
  await adminContext();
  const systems = listSystems({ includeArchived: true });
  const categories = listCategories({ includeArchived: true });
  const tags = listTags();
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Taxonomy</div>
          <h1>Systems, categories, tags</h1>
          <p className="lead">Renaming a shelf does not copy the techniques inside it. Deleting is blocked while anything still points here.</p>
        </div>
      </header>
      <Link href="/admin">Back to settings</Link>
      <form className="card row" action={async (formData) => { "use server"; await createSystemAction(formData); }}>
        <input className="input" name="name" placeholder="New system" required aria-label="New system" />
        <input className="input" name="description" placeholder="What belongs here" aria-label="Description" />
        <button className="btn btn-primary" type="submit">Add system</button>
      </form>
      {systems.map((system) => {
        const impact = systemImpact(system.id);
        const children = categories.filter((category) => category.system_id === system.id);
        return (
          <section key={system.id} className="card stack">
            <form className="form-grid" action={async (formData) => { "use server"; await updateSystemAction(formData); }}>
              <input type="hidden" name="id" value={system.id} />
              <input className="input" name="name" defaultValue={system.name} aria-label="System name" />
              <input className="input" name="description" defaultValue={system.description} aria-label="System description" />
              <button className="btn btn-small" type="submit">Save system</button>
            </form>
            <p className="meta">{impact.techniques} technique links · {impact.categories} categories · {system.status}</p>
            <div className="row">
              <form action={async () => { "use server"; await archiveSystemAction(system.id, system.status !== "archived"); }}><button className="btn btn-small" type="submit">{system.status === "archived" ? "Restore" : "Archive"}</button></form>
              <form action={async () => { "use server"; await deleteSystemAction(system.id); }}><button className="btn btn-danger btn-small" type="submit">Delete</button></form>
            </div>
            {children.map((category) => {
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
      })}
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
    </div>
  );
}
