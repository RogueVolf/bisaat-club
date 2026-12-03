import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/Walkthrough", () => ({ default: function Walkthrough() { return null; } }));

import { Stage } from "@/components/Stage";
import Walkthrough from "@/components/Walkthrough";
import { SEED } from "@/content/seed";

function find(node: ReactNode, type: unknown): ReactElement | null {
  if (Array.isArray(node)) {
    for (const n of node) { const f = find(n, type); if (f) return f; }
    return null;
  }
  if (!isValidElement(node)) return null;
  if (node.type === type) return node;
  return find((node.props as { children?: ReactNode }).children, type);
}

describe("Stage", () => {
  it("hands the client walkthrough only the zones: no page prose, no events", () => {
    const draft = {
      id: "d1", title: "DRAFT-EVENT-TITLE", startsAt: "2027-01-10T18:00:00+05:30", endsAt: "2027-01-10T21:00:00+05:30",
      description: "d", price: "Free", published: false,
    };
    const tree = Stage({ content: { ...SEED, events: [draft] } });
    const w = find(tree, Walkthrough);
    expect(w).not.toBeNull();
    const props = w!.props as Record<string, unknown>;
    expect(Object.keys(props.content as object)).toEqual(["zones"]);
    const json = JSON.stringify(props);
    expect(json).not.toContain("DRAFT-EVENT-TITLE");
    expect(json).not.toContain(SEED.pages[0].intro);
  });
});
