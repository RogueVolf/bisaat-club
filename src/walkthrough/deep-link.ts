export interface DeepLink { zone: string | null; mode: "night" | "day" | null }

/**
 * Reference deep links: `#lib` opens at the reading room, `#lib-night` opens it in dark mode.
 * Split on `-`; `night` anywhere wins over `day` anywhere; the zone is the first part only,
 * if it is a known id other than `door`.
 */
export function parseDeepLink(hash: string, zoneIds: string[]): DeepLink {
  const parts = (hash || "").slice(1).split("-"), h = parts[0];
  const mode = parts.indexOf("night") >= 0 ? "night" : parts.indexOf("day") >= 0 ? "day" : null;
  const zone = zoneIds.includes(h) && h !== "door" ? h : null;
  return { zone, mode };
}

export type Mode = "day" | "night";
/** localStorage key holding the visitor's explicit day/night choice (made with the #mode button). */
export const MODE_KEY = "bisaat-mode";

/** Starting mode, everywhere: a `#...-night` / `#...-day` link, else the stored choice, else the system scheme. */
export function initialMode(link: Mode | null, stored: Mode | null, prefersDark: boolean): Mode {
  return link ?? stored ?? (prefersDark ? "night" : "day");
}

/** The stored choice, or null when there is none, it is not "day"/"night", or storage is blocked. */
export function readStoredMode(): Mode | null {
  try {
    const v = localStorage.getItem(MODE_KEY);
    return v === "night" || v === "day" ? v : null;
  } catch {
    return null;
  }
}

export function storeMode(mode: Mode): void {
  try {
    localStorage.setItem(MODE_KEY, mode);
  } catch {
    // private mode or blocked storage: the choice just is not remembered
  }
}

/**
 * Inline <head> script (layout.tsx) that sets `html[data-mode]` before first paint, with the same rules
 * as initialMode: a `#...-night` / `#...-day` link (as in parseDeepLink), else the stored choice, else
 * prefers-color-scheme. Without it a dark-mode phone painted the cream sheet, then faded to ink.
 * It also sets `html[data-zone]` to the link's first part (or "door"), which picks the room poster in
 * globals.css; CSS only has rules for the known zone ids, so anything else shows the door, as in parseDeepLink.
 * Kept in sync with parseDeepLink and initialMode by tests/unit/walkthrough/deep-link.test.ts.
 */
export const MODE_BOOT_SCRIPT =
  "try{var p=(location.hash||'').slice(1).split('-'),d=document.documentElement.dataset,s;" +
  "d.zone=/^[a-z][a-z0-9]*$/.test(p[0])?p[0]:'door';try{s=localStorage.getItem('" + MODE_KEY + "')}catch(e){}" +
  "d.mode=p.indexOf('night')>=0?'night':p.indexOf('day')>=0?'day':" +
  "s=='night'||s=='day'?s:" +
  "window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'night':'day'}catch(e){}";
