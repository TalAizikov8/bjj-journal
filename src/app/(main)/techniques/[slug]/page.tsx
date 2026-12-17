import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AddToClass } from "@/components/add-to-class";
import { VideoPlayer } from "@/components/video-player";
import { deleteTechniqueAction, setTechniqueStatusAction } from "@/lib/actions/content";
import { canWrite, readerContext } from "@/lib/guard";
import { formatClassDate } from "@/lib/format";
import { renderMarkdown } from "@/lib/markdown";
import { searchClasses, techniqueSequence } from "@/lib/services/catalogue";
import { labelFor } from "@/lib/settings";
import { listImages, listVideos } from "@/lib/services/media";
import { instructionalBySlug, instructionalVideos } from "@/lib/services/instructionals";
import { findSystemBySlug, systemFamilyIds } from "@/lib/services/taxonomy";
import { difficultyLabel, requireVisibleTechnique, teachingHistory, techniqueRelations, techniqueTaxonomy, typeLabels } from "@/lib/services/techniques";
import { NotFoundError } from "@/lib/errors";
import { GameLinks } from "@/components/game-links";
import { gamesForTechnique } from "@/lib/games";

function SequenceNav({
  sequence,
  context,
}: {
  sequence: { index: number; total: number; previous: { name: string; slug: string } | null; next: { name: string; slug: string } | null } | null;
  context: { system?: string; all?: string; instructional?: string };
}) {
  if (!sequence || sequence.total < 2) return null;
  return (
    <div className="spread">
      {sequence.previous ? (
        <Link className="btn btn-small" href={sequenceHref(sequence.previous.slug, context)}>Previous · {sequence.previous.name}</Link>
      ) : <span />}
      <span className="meta">{sequence.index + 1} of {sequence.total}</span>
      {sequence.next ? (
        <Link className="btn btn-small btn-primary" href={sequenceHref(sequence.next.slug, context)}>Next · {sequence.next.name}</Link>
      ) : <span />}
    </div>
  );
}

export const dynamic = "force-dynamic";

function sequenceHref(slug: string, context: { system?: string; all?: string; instructional?: string }) {
  const search = new URLSearchParams();
  if (context.system) search.set("system", context.system);
  if (context.all === "1") search.set("all", "1");
  if (context.instructional) search.set("instructional", context.instructional);
  const query = search.toString();
  return query ? `/techniques/${slug}?${query}` : `/techniques/${slug}`;
}

export default async function TechniquePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ system?: string; all?: string; instructional?: string }>;
}) {
  const { slug } = await params;
  const context = await searchParams;
  const { user, settings } = await readerContext();
  let resolved;
  try {
    resolved = requireVisibleTechnique(user, slug);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  if (resolved.redirectedFrom) redirect(sequenceHref(resolved.technique.slug, context));
  const technique = resolved.technique;
  const taxonomy = techniqueTaxonomy(technique.id);
  const relations = techniqueRelations(technique.id).filter((item) => item.technique.status === "published" || canWrite(user));
  const history = teachingHistory(technique.id, user);
  const videos = listVideos(technique.id);
  const primary = videos.find((video) => video.isPrimary) || videos[0];
  const images = listImages(technique.id);
  const groups = new Map<string, typeof relations>();
  for (const relation of relations) {
    const list = groups.get(relation.label) || [];
    list.push(relation);
    groups.set(relation.label, list);
  }
  const recent = canWrite(user) ? searchClasses(user, { pageSize: 8 }).items : [];
  const publishedOnly = !user || user.role === "viewer";
  let sequence: { index: number; total: number; previous: { name: string; slug: string } | null; next: { name: string; slug: string } | null } | null = null;
  if (context.system) {
    const system = findSystemBySlug(context.system);
    if (system && (system.status === "active" || canWrite(user))) {
      const homeOnly = context.all !== "1";
      sequence = techniqueSequence(user, technique.id, {
        systemIds: [system.id],
        homeOnly,
        orderSystemIds: homeOnly ? [system.id] : systemFamilyIds(system.id),
      });
    }
  } else if (context.instructional) {
    const instructional = instructionalBySlug(context.instructional);
    if (instructional) {
      const clips = instructionalVideos(instructional.id, publishedOnly);
      const index = clips.findIndex((clip) => clip.techniqueId === technique.id);
      if (index >= 0) {
        const step = (clip: (typeof clips)[number] | undefined) => clip ? { name: clip.techniqueName, slug: clip.techniqueSlug } : null;
        sequence = { index, total: clips.length, previous: step(clips[index - 1]), next: step(clips[index + 1]) };
      }
    }
  }

  return (
    <div className="stack">
      {technique.status === "archived" ? <div className="banner">This technique is archived. Old class links still open, and it stays out of the normal library.</div> : null}
      {technique.status === "draft" ? <div className="banner">Draft. Viewers cannot see this until you publish it.</div> : null}
      <header className="page-head">
        <div>
          <div className="kicker">{taxonomy.systems[0]?.name || "Unfiled"}</div>
          <h1>{technique.name}</h1>
          <p className="lead">{technique.summary}</p>
          <div className="row" style={{ marginTop: 12 }}>
            {technique.isExample ? <span className="chip chip-warn">Example</span> : null}
            <span className="chip">{labelFor(settings.giOptions, technique.giStatus)}</span>
            <span className="chip">{difficultyLabel(technique.difficulty)}</span>
            {typeLabels(technique.techniqueTypes).map((label) => <span key={label} className="chip">{label}</span>)}
            {technique.alternateNames.map((name) => <span key={name} className="chip">{name}</span>)}
          </div>
        </div>
        {canWrite(user) ? (
          <div className="row">
            <Link className="btn btn-primary" href={`/techniques/${technique.slug}/edit`}>Edit</Link>
            <AddToClass techniqueId={technique.id} classes={recent} />
            {technique.status !== "archived" ? <form action={async () => { "use server"; await setTechniqueStatusAction(technique.id, "archived"); }}><button className="btn" type="submit">Archive</button></form> : <form action={async () => { "use server"; await setTechniqueStatusAction(technique.id, "published"); }}><button className="btn" type="submit">Publish again</button></form>}
            {user?.role === "admin" ? <form action={async () => { "use server"; await deleteTechniqueAction(technique.id); const { redirect: go } = await import("next/navigation"); go("/techniques"); }}><button className="btn btn-danger" type="submit">Delete</button></form> : null}
          </div>
        ) : null}
      </header>
      <div className="grid-2">
        <div className="stack">
          {primary ? (
            <>
              {primary.instructional_slug && primary.instructional_name ? (
                <p className="meta">From <Link href={`/instructionals/${primary.instructional_slug}`}>{primary.instructional_name}</Link></p>
              ) : null}
              <VideoPlayer src={`/api/media/videos/${primary.id}`} title={primary.title} notes={primary.notes} />
              <SequenceNav sequence={sequence} context={context} />
            </>
          ) : (
            <div className="card empty">
              <h2>No video yet</h2>
              <p>Add a demonstration from the technique editor. MP4 and WebM both work.</p>
              <SequenceNav sequence={sequence} context={context} />
            </div>
          )}
          {videos.length > 1 ? (
            <div className="row">
              {videos.map((video) => <a key={video.id} className="chip" href={`#video-${video.id}`}>{video.title}</a>)}
            </div>
          ) : null}
          {technique.explanation ? <article className="prose card" dangerouslySetInnerHTML={{ __html: renderMarkdown(technique.explanation) }} /> : null}
          {technique.steps.length ? (
            <section>
              <h2>Steps</h2>
              <ol className="steps">
                {technique.steps.map((step, index) => (
                  <li key={step.id} className="step"><i>{index + 1}</i><span>{step.text}{images.find((image) => image.step_id === step.id) ? <img src={`/api/media/images/${images.find((image) => image.step_id === step.id)?.id}`} alt="" /> : null}</span></li>
                ))}
              </ol>
            </section>
          ) : null}
          {technique.keyDetails.length ? <section className="card"><h2>Key details</h2><ul>{technique.keyDetails.map((item) => <li key={item}>{item}</li>)}</ul></section> : null}
          {technique.commonMistakes.length ? <section className="card"><h2>Common mistakes</h2><ul>{technique.commonMistakes.map((item) => <li key={item}>{item}</li>)}</ul></section> : null}
        </div>
        <aside className="stack">
          {videos.filter((video) => video.id !== primary?.id).map((video) => (
            <section key={video.id} id={`video-${video.id}`} className="stack">
              <div className="kicker">{video.video_type}</div>
              <h3>{video.title}</h3>
              {video.instructional_slug && video.instructional_name ? (
                <p className="meta">From <Link href={`/instructionals/${video.instructional_slug}`}>{video.instructional_name}</Link></p>
              ) : null}
              <VideoPlayer src={`/api/media/videos/${video.id}`} title={video.title} notes={video.notes} />
            </section>
          ))}
          <section className="card">
            <div className="kicker">Filed under</div>
            {taxonomy.systems.map((system) => <p key={system.id}><Link href={`/systems/${system.slug}`}>{system.trail}</Link>{system.is_primary ? " · home" : ""}</p>)}
            <div className="row" style={{ marginTop: 8 }}>{taxonomy.tags.map((tag) => <span key={tag.id} className="chip">{tag.name}</span>)}</div>
          </section>
          {[...groups.entries()].map(([label, items]) => (
            <section key={label} className="card">
              <div className="kicker">{label}</div>
              {items.map((item) => <p key={item.id}><Link href={`/techniques/${item.technique.slug}`}>{item.technique.name}</Link>{item.notes ? <span className="meta"> · {item.notes}</span> : null}</p>)}
            </section>
          ))}
          <GameLinks games={gamesForTechnique(technique.slug)} />
          <section className="card">
            <div className="kicker">Taught in</div>
            {history.length === 0 ? <p className="meta">Not attached to a class yet.</p> : history.map((row) => (
              <p key={row.id}><Link href={`/classes/${row.id}`}>{formatClassDate(row.class_date, settings.dateFormat)} · {row.title}</Link>{row.concept ? <span className="meta"> · concept</span> : null}</p>
            ))}
          </section>
        </aside>
      </div>
    </div>
  );
}
