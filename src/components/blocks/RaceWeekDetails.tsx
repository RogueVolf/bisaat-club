import { RACE_WEEK } from "@/content/race-week";

/** When, prize and rig price for Race Week, under its heading. */
export function RaceWeekDetails() {
  return (
    <>
      <p className="baithak-sub">{RACE_WEEK.subheading}</p>
      <section className="facts" aria-label="Race Week details">
        <dl>
          <dt>When</dt>
          <dd>{RACE_WEEK.when}</dd>
          <dt>Prize</dt>
          <dd>{RACE_WEEK.prize}</dd>
          <dt>Sim rig</dt>
          <dd>{RACE_WEEK.rigPrice}</dd>
          <dt>Enter</dt>
          <dd>Free. Book a rig on WhatsApp.</dd>
        </dl>
      </section>
    </>
  );
}
