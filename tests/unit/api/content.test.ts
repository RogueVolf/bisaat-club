import { beforeEach, describe, expect, it, vi } from "vitest";
import { SEED } from "@/content/seed";
import { SiteContentSchema } from "@/content/schema";

const getSiteContent = vi.fn();
vi.mock("@/server/content/repository", () => ({
  getSiteContent: () => getSiteContent(),
}));

import { GET } from "@/app/api/content/route";

const req = (qs = "") => new Request(`http://localhost/api/content${qs}`);

beforeEach(() => {
  getSiteContent.mockReset();
  getSiteContent.mockResolvedValue({ content: SEED, source: "db" });
});

describe("GET /api/content", () => {
  it("returns validated content with cache headers", async () => {
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    const body = await res.json();
    expect(body.source).toBe("db");
    expect(SiteContentSchema.safeParse({ ...body.content, pages: [] }).success).toBe(true);
  });

  it("sends published events only and no page prose", async () => {
    const ev = {
      id: "e1", title: "Open night", startsAt: "2027-01-10T18:00:00+05:30", endsAt: "2027-01-10T21:00:00+05:30",
      description: "d", price: "Free", published: true,
    };
    const draft = { ...ev, id: "e2", title: "DRAFT-EVENT-TITLE", published: false };
    getSiteContent.mockResolvedValue({ content: { ...SEED, events: [ev, draft] }, source: "db" });
    const res = await GET(req());
    const text = await res.text();
    const body = JSON.parse(text);
    expect(body.content.events.map((e: { id: string }) => e.id)).toEqual(["e1"]);
    expect(text).not.toContain("DRAFT-EVENT-TITLE");
    expect(body.content).not.toHaveProperty("pages");
    expect(text).not.toContain(SEED.pages[0].intro);
  });

  it.each(["?$where=1", "?a.b=1", "?x=1", "?__proto__=x"])("rejects %s with 400", async (qs) => {
    const res = await GET(req(qs));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_query" });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(getSiteContent).not.toHaveBeenCalled();
  });

  it("returns 500 content_invalid when content fails the schema", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    getSiteContent.mockResolvedValue({ content: { settings: {} }, source: "db" });
    const res = await GET(req());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "content_invalid" });
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
