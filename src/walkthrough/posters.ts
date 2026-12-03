/**
 * Room posters: a still picture of each zone, shown under the canvas (#view::before in globals.css) until
 * the live view has drawn its first frame, and for good without WebGL. `npm run posters` makes them from
 * the live room.
 *
 * Why two shapes, and these sizes: the room camera (verticalFovDeg in math.ts) has a fixed 60° vertical
 * angle while #view is at least as wide as it is tall, so every such view shows the same height and only
 * the sides differ: a 2:1 "landscape" poster lines up exactly, under background-size: cover, with any view
 * from 2:1 to square. Once #view is taller than wide the camera keeps a 70° horizontal angle (vertical
 * clamped to 72°..88°), so a "portrait" poster at 390x538 (1:1.38, where the 88° clamp starts) lines up
 * exactly with any view taller than ~1:1.04, and within 4% between square and that.
 * The camera jumps from 60° to 72° vertical at square, so the shape must follow #view itself, not the
 * window: an iPhone 13 in Safari has a 390x420 room view on the door's card and 390x385 on the reading
 * room's longer one. globals.css picks the shape with a container query on #view for that reason.
 */
export const POSTER_MODES = ["day", "night"] as const;
export type PosterMode = (typeof POSTER_MODES)[number];

/** Capture size in CSS px of #view, and the device pixel ratio it is captured at. */
export const POSTER_SHAPES = {
  portrait: { width: 390, height: 538, scale: 2 },
  landscape: { width: 1280, height: 640, scale: 1 },
} as const;
export type PosterShape = keyof typeof POSTER_SHAPES;

/**
 * Best guess, from the window alone, of whether #view will be taller than wide on the door's card: only
 * for the homepage's <link rel="preload">, which cannot see #view (CSS decides what is actually shown, so
 * a wrong guess costs one extra download, never a wrong picture). #view's height is the window less the
 * header and card: about 244 px on phones up to 740 px tall (259 px at 320 px wide), 270 px above that,
 * 58 px on the desktop layout. Measured (window → #view, CSS px):
 *   iPhone 13 390x664 → 390x420, iPhone SE 320x568 → 320x309, Pixel 5 393x727 → 393x483,
 *   iPad Air 820x1180 → 820x910, iPad mini 768x1024 → 768x754, iPad Pro 1024x1366 → 1024x1308, 1366x800 → 1366x742.
 */
export const POSTER_PRELOAD_TALL_MEDIA =
  "(min-width:351px) and (max-width:859px) and (max-aspect-ratio:3/5), " +
  "(max-width:350px) and (max-aspect-ratio:5/9), " +
  "(min-width:450px) and (max-width:859px) and (max-aspect-ratio:5/7), " +
  "(min-width:860px) and (min-height:521px) and (max-aspect-ratio:10/11)";

export function posterPath(zone: string, mode: PosterMode, shape: PosterShape): string {
  return `/posters/${zone}-${mode}-${shape}.webp`;
}

/** Media for a <link rel="preload"> of one poster: its likely shape and the system colour scheme for its mode. */
export function posterPreloadMedia(mode: PosterMode, shape: PosterShape): string {
  const scheme = `(prefers-color-scheme: ${mode === "night" ? "dark" : "light"})`;
  const tall = "(" + POSTER_PRELOAD_TALL_MEDIA.split(", ").map((q) => `(${q})`).join(" or ") + ")";
  return `${scheme} and ${shape === "portrait" ? tall : `(not ${tall})`}`;
}
