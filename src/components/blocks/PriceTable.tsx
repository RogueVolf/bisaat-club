import type { PriceItem } from "@/content/schema";

type Day = "weekday" | "weekend";

/** "₹300 an hour", "₹500 for 30 days"; sessions, offers, notes and free items show their note instead of a rate. */
export function formatRate(p: PriceItem, day: Day): string {
  const rate = day === "weekday" ? p.weekdayRate : p.weekendRate;
  if (p.unit === "session" || p.unit === "free" || p.unit === "info" || rate === null) return p.note;
  return p.unit === "hour" ? `₹${rate} an hour` : `₹${rate} for ${p.unit}`;
}

/** Rows for the given ids (in that order), or every price when ids is omitted. */
export function PriceTable({ prices, ids, paymentMethods }: { prices: PriceItem[]; ids?: string[]; paymentMethods?: string[] }) {
  const rows = ids ? ids.flatMap((id) => prices.filter((p) => p.id === id)) : prices;
  if (rows.length === 0) return null;
  return (
    <div className="prices">
      <table>
        <thead>
          <tr>
            <th scope="col">Item</th>
            <th scope="col">Weekday</th>
            <th scope="col">Weekend</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => {
            const weekday = formatRate(p, "weekday");
            const weekend = formatRate(p, "weekend");
            const rated = p.unit === "hour" || p.unit === "30 days";
            return (
              <tr key={p.id}>
                <th scope="row">
                  {p.item}
                  {rated && p.note ? <small>{p.note}</small> : null}
                </th>
                {weekday === weekend ? (
                  <td colSpan={2}>{weekday}</td>
                ) : (
                  <>
                    <td>{weekday}</td>
                    <td>{weekend}</td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {paymentMethods?.length ? <p className="pay">{`Payment: ${paymentMethods.join(", ")}`}</p> : null}
    </div>
  );
}
