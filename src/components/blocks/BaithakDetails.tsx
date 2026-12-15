import { BAITHAK } from "@/content/baithak";

/** When, price and seats for Bisaat Baithak, under its heading. */
export function BaithakDetails() {
  return (
    <>
      <p className="baithak-sub">{BAITHAK.subheading}</p>
      <section className="facts" aria-label="Bisaat Baithak details">
        <dl>
          <dt>When</dt>
          <dd>{BAITHAK.when}</dd>
          <dt>First night</dt>
          <dd>{BAITHAK.firstNight}</dd>
          <dt>Price</dt>
          <dd>{BAITHAK.price}</dd>
          <dt>Seats</dt>
          <dd>{`${BAITHAK.seats}. Book on WhatsApp.`}</dd>
        </dl>
      </section>
    </>
  );
}
