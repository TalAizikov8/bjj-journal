import Link from "next/link";
import { readerContext } from "@/lib/guard";
import { GAMES, gameAreas } from "@/lib/games";

export const dynamic = "force-dynamic";

export const metadata = { title: "Ecological Games" };

export default async function GamesPage() {
  await readerContext();
  const areas = gameAreas();
  return (
    <div className="stack">
      <header className="page-head">
        <div>
          <div className="kicker">Games</div>
          <h1>Ecological Games</h1>
          <p className="lead" style={{ maxWidth: "80ch" }}>
            Simple live games, each built around a few related techniques from the journal. Instead of drilling a move on an unresisting partner,
            both players get a goal, a way to win and a few rules, and work out the movement against real resistance. Show the techniques first if you like,
            then play the game, and change the rules to make it easier or harder.
          </p>
        </div>
      </header>
      <section className="card">
        <div className="kicker">How an ecological class works</div>
        <ul>
          <li>Give each player a clear task: something to keep doing, and something that wins the round.</li>
          <li>Add constraints (rules) that make the skill you want show up, such as keeping the hands locked or banning submissions.</li>
          <li>Keep rounds short and reset often, so everyone gets many live reps.</li>
          <li>Coach what you see between rounds, and scale the game rather than stopping to re-teach the move.</li>
        </ul>
        <p className="meta">{GAMES.length} games</p>
      </section>
      {areas.map(({ area, games }) => (
        <section key={area} className="stack">
          <div className="spread"><h2>{area}</h2><span className="meta">{games.length}</span></div>
          <div className="tech-grid">
            {games.map((game) => (
              <Link key={game.slug} href={`/games/${game.slug}`} className="tech-card">
                <span className="chip">{game.shelves.map((shelf) => shelf.name).join(" · ")}</span>
                <h3>{game.name}</h3>
                <p>{game.summary}</p>
                <p className="meta">{game.video ? "Has a video" : "No video yet"}</p>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <section className="card">
        <div className="kicker">Sources on the ecological approach</div>
        <ul>
          <li><a href="https://www.youtube.com/watch?v=A0yWaRTiuqM" target="_blank" rel="noreferrer">Greg Souders: Ecological Dynamics &amp; The Constraints Led Approach to BJJ (Mayn Idea Podcast #142)</a></li>
          <li><a href="https://www.youtube.com/watch?v=Mk6Lau5mxss" target="_blank" rel="noreferrer">Ecopalooza Spring 2024 – Just the Games w/ Coach Greg Souders</a></li>
          <li><a href="https://www.youtube.com/watch?v=DCQgC0gVgE0" target="_blank" rel="noreferrer">Rob Gray: Ecological Approach to MMA &amp; BJJ – From Invariants to Constraints</a></li>
          <li><a href="https://www.sonnybrown.net/ecological-approach-greg-souders-priit-mihkelson/" target="_blank" rel="noreferrer">Ecological Approach vs Progressive Resistance with Greg Souders &amp; Priit Mihkelson (Sonny Brown)</a></li>
          <li><a href="https://www.youtube.com/watch?v=RvEj9-1fp-c" target="_blank" rel="noreferrer">Why Defensive Jiu Jitsu Specialist Switched From SBG to Eco – Priit Mihkelson</a></li>
          <li><a href="https://www.youtube.com/watch?v=ClMnLbdoSuU" target="_blank" rel="noreferrer">BJJ Mental Models Ep. 311: Complexity and Intensity, feat. Chris Paines</a></li>
          <li><a href="https://danjonaher.substack.com/p/ecological-approach-bjj-jiujitsu" target="_blank" rel="noreferrer">The ecological approach: A new method of teaching and learning BJJ (Dan Jonaher)</a></li>
          <li><a href="https://teachsdojo.substack.com/p/three-claecological-games-for-guard" target="_blank" rel="noreferrer">Three CLA/Ecological Games for Guard Passing (James Langille)</a></li>
          <li><a href="https://yourbjjguide.com/how-to-design-your-own-positional-games-in-bjj/" target="_blank" rel="noreferrer">How to Design Your Own Positional Games in BJJ (Your BJJ Guide)</a></li>
        </ul>
      </section>
    </div>
  );
}
