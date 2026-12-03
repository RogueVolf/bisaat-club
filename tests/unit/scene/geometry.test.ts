import { describe, expect, it } from "vitest";
import { buildRoom, RD, RH, RW, S } from "@/scene/procedural/geometry";

/* Phase 1 caster sizes (before the room grew): furniture keeps its real size, so these must not change. */
const PHASE1_CASTERS = { count: 60, largest: 2.1, largestFloor: 1.8, sumX: 27.552, sumY: 30.086, sumZ: 28.028 };

describe("buildRoom", () => {
  const room = buildRoom();

  it("emits whole vertices of 14 floats", () => {
    expect(room.STRIDE).toBe(14);
    expect(room.verts.length % 14).toBe(0);
    expect(room.verts.length).toBeGreaterThan(0);
  });

  it("pads casters to NB = 64 and lamps to NL = 16", () => {
    expect(room.NB).toBe(64);
    expect(room.NL).toBe(16);
    expect(room.casters.length).toBe(64);
    expect(room.lamps.length).toBe(16);
  });

  it("has raw counts within the shader array sizes", () => {
    expect(room.rawCasterCount).toBeGreaterThan(0);
    expect(room.rawCasterCount).toBeLessThanOrEqual(64);
    expect(room.rawLampCount).toBeGreaterThan(0);
    expect(room.rawLampCount).toBeLessThanOrEqual(16);
  });

  it("pads with the reference sentinels", () => {
    expect(room.casters[63]).toEqual([[90, 90, 90], [90, 90, 90]]);
    expect(room.lamps[15]).toEqual([0, -50, 0, 0]);
  });

  it("draws the room 1.4 times the real floor plan, 3.2 m high", () => {
    expect(S).toBe(1.4);
    expect(RW).toBeCloseTo(15.4, 9);
    expect(RD).toBeCloseTo(7.7, 9);
    expect(RH).toBe(3.2);
  });

  it("starts with the floor box first vertex at the new size", () => {
    const first = Array.from(room.verts.slice(0, 14));
    const expected = [0, -0.1, 7.7, 0, 0, 1, 0, 0.569, 0.439, 0.353, 0, 0, 15.4, 0.1];
    expected.forEach((v, i) => expect(first[i]).toBeCloseTo(v, 6));
  });

  it("keeps every shadow caster inside the room (within 0.15 m)", () => {
    const e = 0.15;
    for (const [a, b] of room.casters.slice(0, room.rawCasterCount)) {
      expect(a[0]).toBeGreaterThanOrEqual(-e); expect(b[0]).toBeLessThanOrEqual(RW + e);
      expect(a[1]).toBeGreaterThanOrEqual(-e); expect(b[1]).toBeLessThanOrEqual(RH + e);
      expect(a[2]).toBeGreaterThanOrEqual(-e); expect(b[2]).toBeLessThanOrEqual(RD + e);
    }
  });

  it("keeps furniture at its real size (caster extents match phase 1)", () => {
    const raw = room.casters.slice(0, room.rawCasterCount);
    const size = raw.map(([a, b]) => [b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    expect(raw.length).toBe(PHASE1_CASTERS.count);
    expect(Math.max(...size.map((s) => Math.max(...s)))).toBeCloseTo(PHASE1_CASTERS.largest, 6);
    expect(Math.max(...size.map((s) => Math.max(s[0], s[2])))).toBeCloseTo(PHASE1_CASTERS.largestFloor, 6);
    expect(size.reduce((t, s) => t + s[0], 0)).toBeCloseTo(PHASE1_CASTERS.sumX, 3);
    expect(size.reduce((t, s) => t + s[1], 0)).toBeCloseTo(PHASE1_CASTERS.sumY, 3);
    expect(size.reduce((t, s) => t + s[2], 0)).toBeCloseTo(PHASE1_CASTERS.sumZ, 3);
  });

  it("is pure: two builds are identical", () => {
    const again = buildRoom();
    expect(again.verts.length).toBe(room.verts.length);
    expect(again.rawCasterCount).toBe(room.rawCasterCount);
    expect(Array.from(again.verts.slice(-14))).toEqual(Array.from(room.verts.slice(-14)));
  });
});
