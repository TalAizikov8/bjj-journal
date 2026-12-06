import Link from "next/link";
import { createInstructionalAction } from "@/lib/actions/content";
import { canWrite, readerContext } from "@/lib/guard";
import { listInstructionals, unassignedVideos } from "@/lib/services/instructionals";

export const dynamic = "force-dynamic";

export default async function InstructionalsPage() {
  const { user } = await readerContext();
  const publishedOnly = !user || user.role === "viewer";
  const instructionals = listInstructionals(publishedOnly);
  const loose = canWrite(user) ? unassignedVideos(false) : [];
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Instructionals</div>
          <h1>Where the footage came from</h1>
          <p className="lead">File each video under the instructional it was taken from. Open one to watch those clips in order.</p>
        </div>
      </header>
      {canWrite(user) ? (
        <form className="card row" action={createInstructionalAction}>
          <label className="field" style={{ flex: "1 1 220px" }}>
            <span>Instructional</span>
            <input className="input" name="name" required maxLength={120} placeholder="Go Further Faster" />
          </label>
          <label className="field" style={{ flex: "1 1 180px" }}>
            <span>Instructor</span>
            <input className="input" name="instructor" maxLength={80} placeholder="John Danaher" />
          </label>
          <button className="btn btn-primary" type="submit" style={{ alignSelf: "end" }}>Add instructional</button>
        </form>
      ) : null}
      {instructionals.length ? (
        <div className="system-grid">
          {instructionals.map((item) => (
            <article key={item.id} className="system-card stack">
              <Link href={`/instructionals/${item.slug}`}>
                <div className="kicker">{item.videoCount} {item.videoCount === 1 ? "video" : "videos"}</div>
                <h3>{item.name}</h3>
                {item.instructor ? <p className="meta">{item.instructor}</p> : null}
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <div className="card empty">
          <h2>No instructionals yet</h2>
          <p>Add the name of a series, then choose it on a technique video.</p>
        </div>
      )}
      {canWrite(user) && loose.length ? (
        <section className="stack">
          <h2>Not filed yet</h2>
          <p className="help">These videos are not attached to an instructional. Open the technique and choose one on the video.</p>
          {loose.map((video) => (
            <p key={video.id}>
              <Link href={`/techniques/${video.techniqueSlug}/edit#media`}>{video.techniqueName}</Link>
              <span className="meta"> · {video.title}</span>
            </p>
          ))}
        </section>
      ) : null}
    </div>
  );
}
