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
  // Group into categories, keeping the first-seen order of both the categories and the items within them.
  const groups: { name: string; items: MenuItem[] }[] = [];
  for (const item of items) {
    const key = item.category || "More";
    const group = groups.find((g) => g.name === key) ?? (groups.push({ name: key, items: [] }), groups[groups.length - 1]);
    group.items.push(item);
  }
  return (
    <div className="menu">
      {groups.map((g) => (
        <section key={g.name} className="menu-group" aria-label={g.name}>
          <h2>{g.name}</h2>
          <ul>
            {g.items.map((item) => (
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
