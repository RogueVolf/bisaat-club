import type { MenuItem } from "@/server/menu/repository";

/**
 * The live Food & Drinks list on /food, grouped by category in the owner's order. `items` is null when the menu
 * can't be read right now (not configured, or the database is down): the page still works, it just points at the
 * counter instead.
 */
export function MenuList({ items }: { items: MenuItem[] | null }) {
  if (items === null || items.length === 0) {
    return (
      <p className="menu-empty">Ask at the Pantry counter for what we have today.</p>
    );
  }
  // Group by category (free text the owner typed, e.g. "Coffee"), keeping the first-seen order of the
  // categories and the items within them. Items arrive already sorted by the repository.
  const groups = new Map<string, MenuItem[]>();
  for (const item of items) {
    const key = item.category.trim() || "More";
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(item);
  }
  return (
    <div className="menu">
      {[...groups].map(([key, groupItems]) => (
        <section key={key} className="menu-group" aria-label={key}>
          <h2>{key}</h2>
          <ul>
            {groupItems.map((item) => (
              <li key={item.id}>
                <span className="menu-name">{item.name}</span>
                {item.price ? <span className="menu-price">{item.price}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
