import type { Page } from "@/content/schema";
import { Prose } from "./Prose";

export function Faq({ items }: { items: NonNullable<Page["faq"]> }) {
  return (
    <section className="faq" aria-labelledby="faq-h">
      <h2 id="faq-h">Questions</h2>
      {items.map((q) => (
        <details key={q.question}>
          <summary>{q.question}</summary>
          <Prose text={q.answer} />
        </details>
      ))}
    </section>
  );
}
