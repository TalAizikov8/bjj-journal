import Link from "next/link";
import { notFound } from "next/navigation";
import { VideoPlayer } from "@/components/video-player";
import { deleteInstructionalAction, moveInstructionalVideoAction, updateInstructionalAction } from "@/lib/actions/content";
import { canWrite, readerContext } from "@/lib/guard";
import { instructionalBySlug, instructionalVideos } from "@/lib/services/instructionals";

export const dynamic = "force-dynamic";

export default async function InstructionalPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user } = await readerContext();
  const instructional = instructionalBySlug(slug);
  if (!instructional) notFound();
  const publishedOnly = !user || user.role === "viewer";
  const videos = instructionalVideos(instructional.id, publishedOnly);
  if (publishedOnly && videos.length === 0) notFound();
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Instructional</div>
          <h1>{instructional.name}</h1>
          {instructional.instructor ? <p className="meta">{instructional.instructor}</p> : null}
          {instructional.notes ? <p className="lead">{instructional.notes}</p> : null}
        </div>
        <Link className="btn" href="/instructionals">All instructionals</Link>
      </header>
      {videos.length === 0 ? (
        <div className="card empty">
          <h2>No videos filed here yet</h2>
          <p>Open a technique, edit its video, and choose this instructional.</p>
        </div>
      ) : (
        videos.map((video, index) => (
          <article key={video.id} className="card stack">
            <div className="spread">
              <div>
                <div className="meta">{index + 1}. <Link href={`/techniques/${video.techniqueSlug}?instructional=${instructional.slug}`}>{video.techniqueName}</Link></div>
                <h3>{video.title}</h3>
                {video.description ? <p>{video.description}</p> : null}
              </div>
              {canWrite(user) && videos.length > 1 ? (
                <div className="row">
                  <form action={async () => { "use server"; await moveInstructionalVideoAction(video.id, -1); }}>
                    <button className="btn btn-ghost btn-small" type="submit" aria-label={`Move ${video.title} up`}>Up</button>
                  </form>
                  <form action={async () => { "use server"; await moveInstructionalVideoAction(video.id, 1); }}>
                    <button className="btn btn-ghost btn-small" type="submit" aria-label={`Move ${video.title} down`}>Down</button>
                  </form>
                </div>
              ) : null}
            </div>
            <VideoPlayer src={`/api/media/videos/${video.id}`} title={video.title} notes={video.notes} />
          </article>
        ))
      )}
      {canWrite(user) ? (
        <form className="card stack" action={updateInstructionalAction.bind(null, instructional.id)}>
          <div className="kicker">Edit</div>
          <label className="field"><span>Name</span><input className="input" name="name" required maxLength={120} defaultValue={instructional.name} /></label>
          <label className="field"><span>Instructor</span><input className="input" name="instructor" maxLength={80} defaultValue={instructional.instructor} /></label>
          <label className="field"><span>Notes</span><textarea className="textarea" name="notes" maxLength={2000} defaultValue={instructional.notes} /></label>
          <div className="row">
            <button className="btn btn-small" type="submit">Save instructional</button>
            <button className="btn btn-ghost btn-small" type="submit" formAction={deleteInstructionalAction.bind(null, instructional.id)}>Delete instructional</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
