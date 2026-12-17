import Link from "next/link";
import type { Game } from "@/lib/games";

/** A short list of ecological games, shown on the shelf, technique and class pages they belong to. */
export function GameLinks({ games, title = "Ecological games" }: { games: Game[]; title?: string }) {
  if (!games.length) return null;
  return (
    <section className="card">
      <div className="kicker">{title}</div>
      {games.map((game) => (
        <p key={game.slug}>
          <Link href={`/games/${game.slug}`}>{game.name}</Link> <span className="meta">· {game.area}</span>
        </p>
      ))}
    </section>
  );
}
