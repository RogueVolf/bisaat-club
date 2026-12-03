"use client";

import { useLinkStatus } from "next/link";
import { createPortal } from "react-dom";
import { PageSkeleton } from "./PageSkeleton";

/**
 * Put inside a page <Link>. When that link is tapped before anything of the page has been prefetched
 * (a tap in the first moments after load), Next keeps the old page on screen until the server answers.
 * This covers the content under the header with the loading skeleton for that wait, so the tap shows at
 * once. A prefetched page navigates straight away and this never shows.
 */
export function PendingPage() {
  const { pending } = useLinkStatus();
  // Starts below wherever the header ends (its height changes with the viewport; it may have scrolled away)
  const placeBelowHeader = (el: HTMLDivElement | null) => {
    if (el) el.style.top = `${Math.max(0, document.getElementById("top")?.getBoundingClientRect().bottom ?? 0)}px`;
  };
  if (!pending) return null;
  return createPortal(
    // A portal still bubbles React events to the Link, so a tap on the cover must not navigate again
    <div id="pendingpage" ref={placeBelowHeader} onClick={(e) => e.stopPropagation()}>
      <div className="inner">
        <PageSkeleton />
      </div>
    </div>,
    document.body,
  );
}
