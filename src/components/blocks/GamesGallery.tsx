import { gameImage, type Game } from "@/content/games";

/** A grid of the board and card games on the shelf, each a tile image with its name underneath. */
export function GamesGallery({ games }: { games: Game[] }) {
  if (games.length === 0) return null;
  return (
    <section className="games" aria-labelledby="games-h">
      <h2 id="games-h">On the shelf</h2>
      <ul className="games-grid">
        {games.map((g) => (
          <li key={g.slug}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={gameImage(g.slug)} alt={g.name} width={240} height={240} loading="lazy" />
            <span>{g.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
