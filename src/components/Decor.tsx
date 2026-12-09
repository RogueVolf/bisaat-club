/**
 * Line ornaments for the booking pages: a chess knight, a die, a game controller, a steering wheel and an open
 * book, the club's floor in five marks. Inline SVG (no requests), drawn in `currentColor`; the CSS sets the
 * colour (the kicker colour, so night mode follows) and a low opacity. All of it is aria-hidden decoration and
 * none of it takes pointer events, so it never covers text or a tap target.
 */

export type OrnamentName = "knight" | "die" | "controller" | "wheel" | "book";

const PATHS: Record<OrnamentName, React.ReactNode> = {
  knight: (
    <>
      <path d="M6.5 21h11M8 21l.6-2.6h6.8L16 21" />
      <path d="M8.9 18.4c-.3-2.6.7-4.2 2.7-5.6l-3.1.4c-.9.1-1.6-.3-1.9-1l-.3-.8 3.6-4.2.6-2.7 1.6 1.6c3.6.6 5.7 3.6 5.4 8.3l-.4 4" />
      <path d="M12.2 8.4h.01" />
    </>
  ),
  die: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="3.2" />
      <path d="M8.6 8.6h.01M15.4 8.6h.01M12 12h.01M8.6 15.4h.01M15.4 15.4h.01" strokeWidth="2.2" />
    </>
  ),
  controller: (
    <>
      <path d="M7.2 8h9.6a4 4 0 0 1 3.9 3.1l1 4.7a2.5 2.5 0 0 1-4.3 2.2L15.6 16H8.4L6.6 18a2.5 2.5 0 0 1-4.3-2.2l1-4.7A4 4 0 0 1 7.2 8z" />
      <path d="M7.8 10.6v3M6.3 12.1h3" />
      <path d="M15.6 11.2h.01M17.6 13.2h.01" strokeWidth="2" />
    </>
  ),
  wheel: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M12 14.4v6.2M9.7 11.3 3.6 9.6M14.3 11.3l6.1-1.7" />
    </>
  ),
  book: (
    <>
      <path d="M12 6.8C9.9 5.3 6.8 4.8 3 5.2v12.6c3.8-.4 6.9.1 9 1.6 2.1-1.5 5.2-2 9-1.6V5.2c-3.8-.4-6.9.1-9 1.6z" />
      <path d="M12 6.8v12.6" />
    </>
  ),
};

export function Ornament({ name, className }: { name: OrnamentName; className?: string }) {
  return (
    <svg
      className={className ? `orn ${className}` : "orn"}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {PATHS[name]}
    </svg>
  );
}

const ROW: OrnamentName[] = ["knight", "die", "controller", "wheel", "book"];

/**
 * A heading framed by ornaments: on wide screens a knight in the left margin and a small cluster at the end of
 * the heading line; on phones (under 900 px) a quiet row of all five under the heading instead.
 */
export function DecorHeading({ children, lead = "knight", trail = ["die", "wheel"] }: {
  children: React.ReactNode;
  lead?: OrnamentName;
  trail?: OrnamentName[];
}) {
  return (
    <div className="decor-head">
      <span className="decor decor-lead" aria-hidden="true">
        <Ornament name={lead} />
      </span>
      {children}
      <span className="decor decor-trail" aria-hidden="true">
        {trail.map((n) => (
          <Ornament key={n} name={n} />
        ))}
      </span>
      <span className="decor decor-row" aria-hidden="true">
        {ROW.map((n) => (
          <Ornament key={n} name={n} />
        ))}
      </span>
    </div>
  );
}

/** Two ornaments in the page margins beside a card, shown only at 900 px and wider. */
export function DecorMargins({ left, right }: { left: OrnamentName; right: OrnamentName }) {
  return (
    <>
      <span className="decor decor-margin decor-margin-l" aria-hidden="true">
        <Ornament name={left} />
      </span>
      <span className="decor decor-margin decor-margin-r" aria-hidden="true">
        <Ornament name={right} />
      </span>
    </>
  );
}
