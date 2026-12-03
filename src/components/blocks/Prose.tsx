/** Plain-text prose: one <p> per paragraph, paragraphs separated by a blank line. */
export function Prose({ text }: { text: string }) {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p, i) => <p key={i}>{p}</p>);
}
