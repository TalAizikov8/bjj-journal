import Link from "next/link";
import { readerContext, canWrite } from "@/lib/guard";
import { addDays, formatClassDate, formatDayNumber, formatMonthLabel, monthGrid, startOfWeek, todayIso, weekDays, weekdayLabels } from "@/lib/format";
import { one } from "@/lib/query";
import { techniqueNamesByClass } from "@/lib/services/classes";
import { searchClasses } from "@/lib/services/catalogue";
import { preference } from "@/lib/settings";
import { labelFor } from "@/lib/settings";
import { systemChoices } from "@/lib/services/taxonomy";
import { rememberViewAction } from "@/lib/actions/content";

export const dynamic = "force-dynamic";

export default async function ClassesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const { user, settings } = await readerContext();
  const today = todayIso(settings.timezone);
  const requested = one(params.view);
  const stored = user ? preference(user.id, "classes.view") : undefined;
  const view = requested || stored || "week";
  if (user && requested && requested !== stored) await rememberViewAction("classes.view", requested);
  const anchor = one(params.date) || today;
  const includeArchived = one(params.archived) === "1";
  const range = view === "month"
    ? { from: monthGrid(anchor, settings.weekStartsOn)[0], to: monthGrid(anchor, settings.weekStartsOn)[41] }
    : view === "list"
      ? { from: one(params.from) || addDays(today, -60), to: one(params.to) || addDays(today, 30) }
      : { from: startOfWeek(anchor, settings.weekStartsOn), to: addDays(startOfWeek(anchor, settings.weekStartsOn), 6) };
  const classes = searchClasses(user, {
    q: one(params.q),
    from: range.from,
    to: range.to,
    classType: one(params.type),
    status: one(params.status),
    systemId: one(params.system),
    includeArchived,
    page: 1,
    pageSize: 120,
  }).items;
  const names = techniqueNamesByClass(classes.map((item) => item.id));
  const systems = systemChoices();
  const days = view === "month" ? monthGrid(anchor, settings.weekStartsOn) : weekDays(anchor, settings.weekStartsOn);
  const labels = weekdayLabels(settings.weekStartsOn);
  const prev = view === "month" ? addDays(anchor, -30) : addDays(anchor, -7);
  const next = view === "month" ? addDays(anchor, 30) : addDays(anchor, 7);
  const query = (patch: Record<string, string>) => {
    const nextParams = new URLSearchParams();
    const merged = { view, date: anchor, type: one(params.type), status: one(params.status), system: one(params.system), q: one(params.q), archived: one(params.archived), ...patch };
    for (const [key, value] of Object.entries(merged)) if (value) nextParams.set(key, value);
    return `/classes?${nextParams}`;
  };

  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Classes & Library</div>
          <h1>{view === "month" ? formatMonthLabel(anchor) : `Week of ${formatClassDate(range.from, settings.dateFormat)}`}</h1>
          <p className="lead">A class is a date and an order of techniques. The techniques themselves stay in the shared library.</p>
        </div>
        {canWrite(user) ? <Link className="btn btn-primary" href={`/classes/new?date=${anchor}`}>New class</Link> : null}
      </header>
      <div className="spread">
        <div className="tabs">
          <Link className={view === "week" ? "active" : ""} href={query({ view: "week" })}>Week</Link>
          <Link className={view === "month" ? "active" : ""} href={query({ view: "month" })}>Month</Link>
          <Link className={view === "list" ? "active" : ""} href={query({ view: "list" })}>List</Link>
        </div>
        <div className="row">
          <Link className="btn btn-small" href={query({ date: prev })}>Previous</Link>
          <Link className="btn btn-small" href={query({ date: today })}>Today</Link>
          <Link className="btn btn-small" href={query({ date: next })}>Next</Link>
        </div>
      </div>
      <form className="filters" method="get">
        <input type="hidden" name="view" value={view} />
        <input type="hidden" name="date" value={anchor} />
        <input className="input" style={{ maxWidth: 220 }} name="q" defaultValue={one(params.q)} placeholder="Search classes" aria-label="Search classes" />
        <select className="select" style={{ maxWidth: 160 }} name="type" defaultValue={one(params.type)} aria-label="Class type">
          <option value="">All types</option>
          {settings.classTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <select className="select" style={{ maxWidth: 160 }} name="status" defaultValue={one(params.status)} aria-label="Status">
          <option value="">Any status</option>
          <option value="planned">Planned</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <select className="select" style={{ maxWidth: 200 }} name="system" defaultValue={one(params.system)} aria-label="System">
          <option value="">Any system</option>
          {systems.map((system) => <option key={system.id} value={system.id}>{system.name}</option>)}
        </select>
        {canWrite(user) ? <label className="check"><input type="checkbox" name="archived" value="1" defaultChecked={includeArchived} /> Archived</label> : null}
        <button className="btn btn-small" type="submit">Apply</button>
        <Link className="btn btn-ghost btn-small" href="/classes">Clear all</Link>
      </form>
      {view === "list" ? (
        <div className="timeline">
          {classes.length === 0 ? <div className="card empty"><h2>No classes in this range</h2><p>Record one, then pick techniques from the library.</p></div> : classes.map((item) => (
            <Link key={item.id} href={`/classes/${item.id}`} className={`class-card ${item.status === "cancelled" ? "cancelled" : ""}`}>
              <div className="spread">
                <h3>{item.title}</h3>
                <span className="chip">{item.status}</span>
              </div>
              <p className="meta">{formatClassDate(item.classDate, settings.dateFormat)} · {labelFor(settings.classTypes, item.classType)} · {(names.get(item.id) || []).length} techniques</p>
            </Link>
          ))}
        </div>
      ) : (
        <div>
          <div className="cal" style={{ marginBottom: 8 }}>
            {labels.map((label) => <div key={label} className="cal-label">{label}</div>)}
          </div>
          <div className={view === "month" ? "cal month" : "cal"}>
            {days.map((day) => {
              const dayClasses = classes.filter((item) => item.classDate === day);
              return (
                <section key={day} className={`day${day === today ? " today" : ""}${view === "month" && day.slice(0, 7) !== anchor.slice(0, 7) ? " outside" : ""}`}>
                  <div className="spread">
                    <span className="day-num">{formatDayNumber(day)}</span>
                    {canWrite(user) ? <Link className="meta" href={`/classes/new?date=${day}`}>Add</Link> : null}
                  </div>
                  {dayClasses.map((item) => (
                    <Link key={item.id} href={`/classes/${item.id}`} className={`event ${item.status === "cancelled" ? "cancelled" : ""}`}>
                      <div className="meta">{item.status} · {labelFor(settings.classTypes, item.classType)}</div>
                      <h3 style={{ fontSize: 16 }}>{item.title}</h3>
                      <div className="meta">{(names.get(item.id) || []).slice(0, 3).join(" · ") || "No techniques yet"}</div>
                    </Link>
                  ))}
                </section>
              );
            })}
          </div>
        </div>
      )}
      <p className="meta">The library lives with the classes. Open a class and choose techniques, or browse <Link href="/techniques">all techniques</Link>.</p>
    </div>
  );
}
