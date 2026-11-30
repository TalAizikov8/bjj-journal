import Link from "next/link";
import { AddToClass } from "@/components/add-to-class";
import { bulkStatusAction, saveViewAction } from "@/lib/actions/content";
import { techniqueFilters } from "@/lib/catalogue-query";
import { canWrite, readerContext } from "@/lib/guard";
import { many, one, pageNumber } from "@/lib/query";
import { savedViews, searchClasses, searchTechniques } from "@/lib/services/catalogue";
import { labelFor } from "@/lib/settings";
import { listCategories, listTags, systemChoices } from "@/lib/services/taxonomy";

export const dynamic = "force-dynamic";

export default async function TechniquesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const { user, settings } = await readerContext();
  const filters = techniqueFilters(params, settings);
  const result = searchTechniques(user, filters);
  const systems = systemChoices();
  const categories = listCategories();
  const tags = listTags();
  const recentClasses = canWrite(user) ? searchClasses(user, { pageSize: 8 }).items : [];
  const views = user && canWrite(user) ? savedViews(user.id, "technique") : [];
  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const queryBase = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    for (const item of many(value as string | string[] | undefined)) if (key !== "page") queryBase.append(key, item);
  }

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">All techniques</div>
          <h1>The library</h1>
          <p className="lead">{result.total} {result.total === 1 ? "technique" : "techniques"}. Each one exists once, no matter how many classes use it.</p>
        </div>
        {canWrite(user) ? <Link className="btn btn-primary" href="/techniques/new">New technique</Link> : null}
      </header>
      {views.length ? <div className="row">{views.map((view) => <Link key={view.id} className="chip" href={`/techniques?${view.query}`}>{view.name}</Link>)}</div> : null}
      <form className="filters" method="get">
        <input className="input" style={{ maxWidth: 240 }} name="q" defaultValue={filters.q} placeholder="Search name, notes, steps" aria-label="Search techniques" />
        <details className="filter-pop"><summary className="btn btn-small">System</summary><div className="filter-menu">{systems.map((system) => <label key={system.id}><input type="checkbox" name="system" value={system.id} defaultChecked={filters.systemIds?.includes(system.id)} /> {system.name}</label>)}</div></details>
        <details className="filter-pop"><summary className="btn btn-small">Category</summary><div className="filter-menu">{categories.map((category) => <label key={category.id}><input type="checkbox" name="category" value={category.id} defaultChecked={filters.categoryIds?.includes(category.id)} /> {category.name}</label>)}</div></details>
        <details className="filter-pop"><summary className="btn btn-small">Gi / No-Gi</summary><div className="filter-menu">{settings.giOptions.map((item) => <label key={item.value}><input type="checkbox" name="gi" value={item.value} defaultChecked={filters.gi?.includes(item.value)} /> {item.label}</label>)}</div></details>
        <details className="filter-pop"><summary className="btn btn-small">Type</summary><div className="filter-menu">{settings.techniqueTypes.map((item) => <label key={item.value}><input type="checkbox" name="type" value={item.value} defaultChecked={filters.types?.includes(item.value)} /> {item.label}</label>)}</div></details>
        <details className="filter-pop"><summary className="btn btn-small">Difficulty</summary><div className="filter-menu">{settings.difficulties.map((item) => <label key={item.value}><input type="checkbox" name="difficulty" value={item.value} defaultChecked={filters.difficulties?.includes(item.value)} /> {item.label}</label>)}</div></details>
        <details className="filter-pop"><summary className="btn btn-small">Tag</summary><div className="filter-menu">{tags.map((tag) => <label key={tag.id}><input type="checkbox" name="tag" value={tag.id} defaultChecked={filters.tagIds?.includes(tag.id)} /> {tag.name}</label>)}</div></details>
        <label className="field"><span>Taught from</span><input className="input" type="date" name="from" defaultValue={one(params.from)} /></label>
        <label className="field"><span>Taught to</span><input className="input" type="date" name="to" defaultValue={one(params.to)} /></label>
        <select className="select" name="sort" defaultValue={filters.sort} aria-label="Sort">
          <option value="recent">Recently added</option>
          <option value="updated">Recently updated</option>
          <option value="alpha">Alphabetical</option>
          <option value="taught">Recently taught</option>
          <option value="oldest_taught">Oldest taught</option>
          <option value="frequent">Most taught</option>
        </select>
        {canWrite(user) ? (
          <select className="select" name="status" defaultValue={one(params.status)} aria-label="Status">
            <option value="">Drafts and published</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        ) : null}
        <button className="btn btn-small" type="submit">Apply</button>
        <Link className="btn btn-ghost btn-small" href="/techniques">Clear all</Link>
      </form>
      {canWrite(user) ? (
        <form className="row" action={async (formData) => {
          "use server";
          const name = String(formData.get("viewName") || "");
          if (name) await saveViewAction(name, "technique", queryBase.toString());
        }}>
          <input className="input" style={{ maxWidth: 220 }} name="viewName" placeholder="Save this view" aria-label="Saved view name" />
          <button className="btn btn-small" type="submit">Save view</button>
        </form>
      ) : null}
      {result.items.length === 0 ? (
        <div className="card empty">
          <h2>No techniques match</h2>
          <p>Remove a filter, or add the technique if it is not in the library yet.</p>
          {canWrite(user) ? <Link className="btn btn-primary" href="/techniques/new">New technique</Link> : null}
        </div>
      ) : (
        <div className="tech-grid">
          {result.items.map((item) => (
            <article key={item.id} className="tech-card stack">
              <Link href={`/techniques/${item.slug}`}>
                <div className="thumb">{item.coverMediaId ? <img src={`/api/media/images/${item.coverMediaId}`} alt="" /> : <span>No still</span>}</div>
                <div className="row" style={{ marginTop: 10 }}>
                  {item.isExample ? <span className="chip chip-warn">Example</span> : null}
                  {item.status !== "published" ? <span className="chip">{item.status}</span> : null}
                  <span className="chip">{labelFor(settings.giOptions, item.giStatus)}</span>
                </div>
                <h3>{item.name}</h3>
                <p className="meta">{[item.systemName, item.categoryName].filter(Boolean).join(" · ") || "Unfiled"}</p>
                <p>{item.summary}</p>
                <p className="meta">{item.taughtCount ? `Taught in ${item.taughtCount} ${item.taughtCount === 1 ? "class" : "classes"}` : "Not taught yet"}</p>
              </Link>
              {canWrite(user) ? <AddToClass techniqueId={item.id} classes={recentClasses} /> : null}
            </article>
          ))}
        </div>
      )}
      <div className="pager">
        <span className="meta">Page {result.page} of {pages}</span>
        <div className="row">
          {result.page > 1 ? <Link className="btn btn-small" href={`/techniques?${queryBase.toString()}&page=${result.page - 1}`}>Previous</Link> : null}
          {result.page < pages ? <Link className="btn btn-small" href={`/techniques?${queryBase.toString()}&page=${pageNumber(String(result.page + 1))}`}>Next</Link> : null}
        </div>
      </div>
      {canWrite(user) && result.items.length ? (
        <form action={async (formData) => {
          "use server";
          const ids = formData.getAll("id").map(String);
          const status = String(formData.get("bulk") || "");
          if (ids.length && (status === "published" || status === "archived" || status === "draft")) await bulkStatusAction(ids, status);
        }} className="card stack">
          <div className="kicker">Bulk update</div>
          <p className="help">Tick techniques, then publish or archive them together.</p>
          {result.items.map((item) => <label key={item.id} className="check"><input type="checkbox" name="id" value={item.id} /> {item.name}</label>)}
          <div className="row">
            <button className="btn btn-small" name="bulk" value="published" type="submit">Publish selected</button>
            <button className="btn btn-small" name="bulk" value="draft" type="submit">Mark draft</button>
            <button className="btn btn-small" name="bulk" value="archived" type="submit">Archive selected</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
