export function HouseRules({ rules }: { rules: string[] }) {
  return (
    <section className="rules" aria-labelledby="rules-h">
      <h2 id="rules-h">House rules</h2>
      <ul>
        {rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </section>
  );
}
