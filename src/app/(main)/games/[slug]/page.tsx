import Link from "next/link";
import { notFound } from "next/navigation";
import { VideoPlayer } from "@/components/video-player";
import { readerContext } from "@/lib/guard";
import { formatClassDate } from "@/lib/format";
import { GAMES, findGame } from "@/lib/games";
import { gameClasses, gameShelves, gameTechniques } from "@/lib/game-links";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: findGame(slug)?.name ?? "Game" };
}

export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { user, settings } = await readerContext();
  const game = findGame(slug);
  if (!game) notFound();
  const techniques = gameTechniques(game, user);
  const shelves = gameShelves(game);
  const classes = gameClasses(game, user);
  const index = GAMES.findIndex((item) => item.slug === game.slug);
  const previous = index > 0 ? GAMES[index - 1] : null;
  const next = index < GAMES.length - 1 ? GAMES[index + 1] : null;
  const highlight = techniques.find((item) => item.videoId);

  return (
    <div className="stack">
      <div className="row">
        <Link className="chip" href="/games">Ecological Games</Link>
        {shelves.map((shelf) => <Link key={shelf.slug} className="chip" href={`/systems/${shelf.slug}`}>{shelf.name}</Link>)}
      </div>
      <header className="page-head">
        <div>
          <div className="kicker">{game.area} · Ecological game</div>
          <h1>{game.name}</h1>
          <p className="lead" style={{ maxWidth: "80ch" }}>{game.summary}</p>
        </div>
      </header>
      <div className="grid-2">
        <div className="stack">
          <section className="card">
            <div className="kicker">Start position</div>
            <p>{game.start}</p>
          </section>
          <section className="card">
            <h2>Goals and how to win</h2>
            {game.goals.map((goal) => (
              <div key={goal.player} style={{ marginTop: 10 }}>
                <strong>{goal.player}</strong>
                <p>{goal.goal}</p>
                <p className="meta">Wins when: {goal.wins}</p>
              </div>
            ))}
          </section>
          <section className="card">
            <h2>Rules and constraints</h2>
            <ul>{game.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
          </section>
          <section className="card">
            <div className="kicker">Rounds and resets</div>
            <p>{game.rounds}</p>
          </section>
          <div className="grid-2">
            <section className="card">
              <h2>Make it easier</h2>
              <ul>{game.easier.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
            <section className="card">
              <h2>Make it harder</h2>
              <ul>{game.harder.map((item) => <li key={item}>{item}</li>)}</ul>
            </section>
          </div>
          <section className="card">
            <h2>What the coach watches for</h2>
            <ul>{game.watch.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>
          {game.video ? (
            <section className="card">
              <div className="kicker">Video of a similar game</div>
              <p><a href={game.video.url} target="_blank" rel="noreferrer">{game.video.title}</a></p>
              <p className="meta">{game.video.note}</p>
            </section>
          ) : null}
        </div>
        <aside className="stack">
          {highlight?.videoId ? (
            <section className="stack">
              <div className="kicker">Highlight from the techniques</div>
              <VideoPlayer src={`/api/media/videos/${highlight.videoId}`} title={highlight.name} notes={[]} />
              <p className="meta"><Link href={`/techniques/${highlight.slug}`}>{highlight.name}</Link></p>
            </section>
          ) : null}
          <section className="card">
            <div className="kicker">Techniques this game trains</div>
            {techniques.length === 0 ? <p className="meta">None of these techniques are in the journal yet.</p> : techniques.map((item) => (
              <p key={item.slug}><Link href={`/techniques/${item.slug}`}>{item.name}</Link></p>
            ))}
          </section>
          {shelves.length ? (
            <section className="card">
              <div className="kicker">Shelves</div>
              {shelves.map((shelf) => <p key={shelf.slug}><Link href={`/systems/${shelf.slug}`}>{shelf.name}</Link></p>)}
            </section>
          ) : null}
          {classes.length ? (
            <section className="card">
              <div className="kicker">Used in classes</div>
              {classes.map((item) => <p key={item.id}><Link href={`/classes/${item.id}`}>{formatClassDate(item.classDate, settings.dateFormat)} · {item.title}</Link></p>)}
            </section>
          ) : null}
        </aside>
      </div>
      <div className="spread">
        {previous ? <Link href={`/games/${previous.slug}`}>Previous · {previous.name}</Link> : <span />}
        {next ? <Link href={`/games/${next.slug}`}>Next · {next.name}</Link> : <span />}
      </div>
    </div>
  );
}
