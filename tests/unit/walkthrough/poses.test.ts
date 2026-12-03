import { describe, expect, it } from "vitest";
import { SEED } from "@/content/seed";
import { RD, RW } from "@/scene/procedural/geometry";
import { buildViewProjection, EYE, projectPoint } from "@/walkthrough/math";

/* A 390x520 portrait view: an iPhone-class canvas between the header and the sheet. */
const W = 390, H = 520;
const pv = (z: (typeof SEED.zones)[number]) => buildViewProjection({ x: z.cam[0], z: z.cam[1], eyeY: EYE, yaw: z.yaw, pitch: z.pitch }, W, H);

describe("seed zone poses in the larger room", () => {
  for (const z of SEED.zones) {
    it(`${z.id}: the camera stands inside the room with 0.4 m to spare`, () => {
      expect(z.cam[0]).toBeGreaterThanOrEqual(0.4);
      expect(z.cam[0]).toBeLessThanOrEqual(RW - 0.4);
      expect(z.cam[1]).toBeGreaterThanOrEqual(0.4);
      expect(z.cam[1]).toBeLessThanOrEqual(RD - 0.4);
    });

    if (z.at) {
      const at = z.at;
      it(`${z.id}: its own spot projects inside the view, 24 px in from the edges`, () => {
        const p = projectPoint(pv(z), at, W, H);
        expect(p).not.toBeNull();
        expect(p![0]).toBeGreaterThanOrEqual(24);
        expect(p![0]).toBeLessThanOrEqual(W - 24);
        expect(p![1]).toBeGreaterThanOrEqual(24);
        expect(p![1]).toBeLessThanOrEqual(H - 24);
      });
    }
  }

  it("from the door, at least 4 of the 5 spots lie within 100° of the view direction", () => {
    const door = SEED.zones.find((z) => z.id === "door")!;
    const spots = SEED.zones.filter((z) => z.at && z.id !== "door");
    expect(spots).toHaveLength(5);
    const near = spots.filter((z) => {
      const b = Math.atan2(z.at![0] - door.cam[0], -(z.at![2] - door.cam[1])) * 180 / Math.PI;
      return Math.abs(((b - door.yaw + 540) % 360) - 180) <= 100;
    });
    expect(near.length).toBeGreaterThanOrEqual(4);
  });
});
