"use client";

import { useEffect } from "react";
import { readStoredMode, storeMode } from "@/walkthrough/deep-link";

/**
 * Day/evening toggle. On the homepage the walk-through controller wires it, because it also relights the
 * room. On inner pages (`standalone`) it flips `html[data-mode]` itself and remembers the choice; system
 * scheme changes apply only while nothing is stored. The pre-paint script in the layout sets the first value.
 */
export function ModeToggle({ standalone = false }: { standalone?: boolean }) {
  useEffect(() => {
    if (!standalone || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    if (typeof mq.addEventListener !== "function") return;
    // The system scheme only applies while the visitor has not picked a mode themselves
    const onChange = (e: MediaQueryListEvent) => {
      if (!readStoredMode()) document.documentElement.dataset.mode = e.matches ? "night" : "day";
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [standalone]);
  const toggle = () => {
    const html = document.documentElement;
    const mode = html.dataset.mode === "night" ? "day" : "night";
    html.dataset.mode = mode;
    storeMode(mode);
  };
  return (
    <button id="mode" type="button" aria-label="Switch between day and evening lighting" onClick={standalone ? toggle : undefined}>
      <svg id="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4"></circle>
        <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"></path>
      </svg>
      <svg id="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"></path>
      </svg>
    </button>
  );
}
