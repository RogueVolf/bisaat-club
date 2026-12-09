import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const runTick = vi.hoisted(() => vi.fn());
vi.mock("@/server/bookings/tick", () => ({ runTick }));

import { GET, POST } from "@/app/api/jobs/tick/route";

const req = (auth?: string, method = "GET") =>
  new Request("http://localhost/api/jobs/tick", { method, headers: auth ? { authorization: auth } : {} });

describe("/api/jobs/tick", () => {
  const saved = process.env.CRON_SECRET;
  beforeEach(() => {
    process.env.CRON_SECRET = "s3cret-value";
    runTick.mockReset().mockResolvedValue({ expired: 1, sent: 2, failed: 0, purged: 0 });
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = saved;
  });

  it("401 without or with a wrong token, and does not run", async () => {
    expect((await GET(req())).status).toBe(401);
    expect((await GET(req("Bearer nope"))).status).toBe(401);
    expect((await GET(req("s3cret-value"))).status).toBe(401);
    expect(runTick).not.toHaveBeenCalled();
  });

  it("200 with the counts for GET and POST", async () => {
    const r = await GET(req("Bearer s3cret-value"));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ expired: 1, sent: 2, failed: 0, purged: 0 });
    expect((await POST(req("Bearer s3cret-value", "POST"))).status).toBe(200);
  });

  it("503 when CRON_SECRET is unset", async () => {
    delete process.env.CRON_SECRET;
    expect((await GET(req("Bearer anything"))).status).toBe(503);
  });

  it("500 with no detail when the run fails", async () => {
    runTick.mockRejectedValue(new Error("secret detail"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await GET(req("Bearer s3cret-value"));
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("secret detail");
  });
});
