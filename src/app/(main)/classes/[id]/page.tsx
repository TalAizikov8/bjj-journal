import Link from "next/link";
import { notFound } from "next/navigation";
import { ClassBoard } from "@/components/class-board";
import { ClassLoopPlayer } from "@/components/class-loop-player";
import { archiveClassAction, deleteClassAction, duplicateClassAction } from "@/lib/actions/content";
import { canWrite, readerContext } from "@/lib/guard";
import { formatClassDate } from "@/lib/format";
import { GameLinks } from "@/components/game-links";
import { gamesForClass } from "@/lib/games";
import { classInstructors, classTechniques, classTypeLabel, getClass, neighborClasses, relatedClasses } from "@/lib/services/classes";

export const dynamic = "force-dynamic";

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, settings } = await readerContext();
  const item = getClass(id);
  if (!item || (item.archived && !canWrite(user))) notFound();
  const techniques = classTechniques(id, user);
  const instructors = classInstructors(id);
  const neighbors = neighborClasses(id, item.classDate);
  const related = relatedClasses(id);
  const editable = canWrite(user);

  return (
    <div className="stack">
      {item.archived ? <div className="banner">This class is archived. It stays out of the calendar unless you show archived classes.</div> : null}
      <header className="page-head">
        <div>
          <div className="kicker">{formatClassDate(item.classDate, settings.dateFormat)}</div>
          <h1>{item.title}</h1>
          <div className="row" style={{ marginTop: 10 }}>
            <span className={item.status === "planned" ? "chip chip-gold" : item.status === "cancelled" ? "chip chip-danger" : "chip chip-ok"}>{item.status}</span>
            <span className="chip">{classTypeLabel(item.classType)}</span>
            {item.isExample ? <span className="chip chip-warn">Example</span> : null}
            {item.startTime ? <span className="meta">{item.startTime}{item.endTime ? `–${item.endTime}` : ""}</span> : null}
          </div>
          <p className="meta" style={{ marginTop: 8 }}>{instructors.map((person) => person.label).join(", ") || "No instructor listed"}</p>
        </div>
        {editable ? (
          <div className="row">
            <Link className="btn btn-primary" href={`/classes/${id}/edit`}>Edit class</Link>
            <form action={async () => { "use server"; const result = await duplicateClassAction(id); if (result.ok && result.data) { const { redirect } = await import("next/navigation"); redirect(`/classes/${result.data.id}/edit`); } }}><button className="btn" type="submit">Duplicate</button></form>
            <form action={async () => { "use server"; await archiveClassAction(id, !item.archived); }}><button className="btn" type="submit">{item.archived ? "Restore" : "Archive"}</button></form>
            {user?.role === "admin" ? <form action={async () => { "use server"; await deleteClassAction(id); const { redirect } = await import("next/navigation"); redirect("/classes"); }}><button className="btn btn-danger" type="submit">Delete class</button></form> : null}
          </div>
        ) : null}
      </header>
      {item.description ? <p className="lead" style={{ whiteSpace: "pre-line", maxWidth: "80ch" }}>{item.description}</p> : null}
      {item.objectives ? <section className="card"><div className="kicker">Objectives</div><p style={{ whiteSpace: "pre-line" }}>{item.objectives}</p></section> : null}
      {item.warmupNotes ? <section className="card"><div className="kicker">Warm-up</div><p style={{ whiteSpace: "pre-line" }}>{item.warmupNotes}</p></section> : null}
      {user?.role === "admin" ? (
        <ClassLoopPlayer
          clips={techniques
            .filter((technique) => !technique.hidden && technique.videos[0])
            .map((technique) => ({
              techniqueId: technique.techniqueId,
              name: technique.name,
              videoId: technique.videos[0].id,
              videoTitle: technique.videos[0].title,
            }))}
        />
      ) : null}
      <section className="stack">
        <div className="spread"><h2>Techniques in teaching order</h2><span className="meta">{techniques.length}</span></div>
        {techniques.length === 0 ? <div className="card empty"><p>Nothing is attached yet.</p>{editable ? <Link className="btn btn-primary" href={`/classes/${id}/edit`}>Choose from the library</Link> : null}</div> : (
          <ClassBoard classId={id} canEdit={editable} items={techniques.map((technique) => ({
            techniqueId: technique.techniqueId,
            name: technique.name,
            slug: technique.slug,
            summary: technique.summary,
            notes: technique.notes,
            systemName: technique.systemName,
            giStatus: technique.giStatus,
            concept: technique.concept,
            hidden: technique.hidden,
            videos: technique.videos,
          }))} />
        )}
      </section>
      <GameLinks games={gamesForClass(id)} title="Ecological games for this class" />
      {editable && item.notes ? <section className="card"><div className="kicker">Private notes</div><p style={{ whiteSpace: "pre-line" }}>{item.notes}</p></section> : null}
      {editable && item.reflections ? <section className="card"><div className="kicker">After class</div><p>{item.reflections}</p></section> : null}
      <div className="spread">
        {neighbors.previous ? <Link href={`/classes/${neighbors.previous.id}`}>Previous · {neighbors.previous.title}</Link> : <span />}
        {neighbors.next ? <Link href={`/classes/${neighbors.next.id}`}>Next · {neighbors.next.title}</Link> : <span />}
      </div>
      {related.length ? (
        <section>
          <h2>Classes that share techniques</h2>
          {related.map((row) => <p key={row.id}><Link href={`/classes/${row.id}`}>{row.title}</Link> <span className="meta">· {row.shared} shared</span></p>)}
        </section>
      ) : null}
    </div>
  );
}
