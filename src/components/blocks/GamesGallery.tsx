import { gameImage, type GameCategory } from "@/content/games";

/** The board and card games on the shelf, grouped by category, each a tile image with its name underneath. */
export function GamesGallery({ categories }: { categories: GameCategory[] }) {
  if (categories.length === 0) return null;
  return (
    <section className="games" aria-labelledby="games-h">
      <h2 id="games-h">On the shelf</h2>
      {categories.map((cat) => (
        <div key={cat.title} className="games-cat">
          <h3>{cat.title}</h3>
          <ul className="games-grid">
            {cat.games.map((g) => (
              <li key={g.slug}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={gameImage(g.slug)} alt={g.name} width={240} height={240} loading="lazy" />
                <span>{g.name}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
