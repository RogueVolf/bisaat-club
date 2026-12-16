// The board and card games on the shelf, shown as a gallery on /third-space, grouped by category. Each tile
// image lives at public/games/<slug>.webp (see public/games/README.md); placeholders there are swapped for
// real photos as they come in. Keep `slug` stable once a photo exists, so the file keeps matching.

export type Game = { slug: string; name: string };
export type GameCategory = { title: string; games: Game[] };

export const GAME_CATEGORIES: GameCategory[] = [
  {
    title: "Strategy",
    games: [
      { slug: "catan", name: "Catan" },
      { slug: "azul", name: "Azul" },
      { slug: "dominion", name: "Dominion" },
      { slug: "cashflow", name: "Cashflow" },
      { slug: "chess", name: "Chess" },
      { slug: "battleship", name: "Battleship" },
    ],
  },
  {
    title: "Party and word games",
    games: [
      { slug: "codenames", name: "Codenames" },
      { slug: "skull", name: "Skull" },
      { slug: "taboo", name: "Taboo" },
      { slug: "funemployed", name: "Funemployed!" },
      { slug: "drawing-without-dignity", name: "Drawing Without Dignity" },
      { slug: "trio", name: "Trio" },
      { slug: "vegetable-stock", name: "Vegetable Stock" },
    ],
  },
  {
    title: "Card games",
    games: [
      { slug: "uno", name: "UNO" },
      { slug: "uno-show-em-no-mercy", name: "UNO Show 'Em No Mercy" },
    ],
  },
  {
    title: "Traditional Indian games",
    games: [
      { slug: "pachisi", name: "Pachisi" },
      { slug: "ashta-chamma", name: "Ashta Chamma" },
    ],
  },
  {
    title: "Also on the shelf",
    games: [
      { slug: "wooden-tumbling-tower", name: "Wooden tumbling tower" },
      { slug: "tic-tac-toe", name: "Tic-tac-toe" },
      { slug: "jigsaw-puzzles", name: "Jigsaw puzzles (252 and 1000 pieces)" },
    ],
  },
];

/** Every game, flattened in category order — for the tile script and the slug↔image check. */
export const GAMES: Game[] = GAME_CATEGORIES.flatMap((c) => c.games);

/** The tile image for a game, served from public/games. */
export const gameImage = (slug: string): string => `/games/${slug}.webp`;
