// The board and card games on the shelf, shown as a gallery on /third-space. Each tile image lives at
// public/games/<slug>.webp (see public/games/README.md); the placeholders there are swapped for real photos
// as they come in. Keep `slug` stable once a photo exists, so the file keeps matching.

export type Game = { slug: string; name: string };

export const GAMES: Game[] = [
  { slug: "catan", name: "Catan" },
  { slug: "azul", name: "Azul" },
  { slug: "dominion", name: "Dominion" },
  { slug: "cashflow", name: "Cashflow" },
  { slug: "chess", name: "Chess" },
  { slug: "battleship", name: "Battleship" },
  { slug: "codenames", name: "Codenames" },
  { slug: "skull", name: "Skull" },
  { slug: "taboo", name: "Taboo" },
  { slug: "funemployed", name: "Funemployed!" },
  { slug: "drawing-without-dignity", name: "Drawing Without Dignity" },
  { slug: "trio", name: "Trio" },
  { slug: "vegetable-stock", name: "Vegetable Stock" },
  { slug: "uno", name: "UNO" },
  { slug: "uno-show-em-no-mercy", name: "UNO Show 'Em No Mercy" },
  { slug: "pachisi", name: "Pachisi" },
  { slug: "ashta-chamma", name: "Ashta Chamma" },
  { slug: "wooden-tumbling-tower", name: "Wooden tumbling tower" },
  { slug: "jigsaw-puzzles", name: "Jigsaw puzzles" },
];

/** The tile image for a game, served from public/games. */
export const gameImage = (slug: string): string => `/games/${slug}.webp`;
