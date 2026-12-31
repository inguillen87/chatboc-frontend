import { describe, expect, it } from "vitest";

import { shouldShowGuideForPath } from "./ScrollMascotGuide";

describe("ScrollMascotGuide route policy", () => {
  it("stays out of executive demo presentations", () => {
    expect(shouldShowGuideForPath("/demo")).toBe(false);
    expect(shouldShowGuideForPath("/demo/gobierno")).toBe(false);
  });

  it("remains available on guided public content", () => {
    expect(shouldShowGuideForPath("/")).toBe(true);
    expect(shouldShowGuideForPath("/encuestas/consulta-ciudadana")).toBe(true);
  });
});

import { guideLead, GUIDE_LEADS } from "./ScrollMascotGuide";
import { describe as d2, expect as e2, it as i2 } from "vitest";

d2("guide leads", () => {
  i2("greets first and then rotates without repeating neighbours", () => {
    e2(guideLead(0)).toMatch(/Hola/);
    e2(guideLead(GUIDE_LEADS.length)).toBe(guideLead(0));
    e2(guideLead(1)).not.toBe(guideLead(2));
  });
});

import { seSuperponen } from "./ScrollMascotGuide";
import { describe as d3, expect as e3, it as i3 } from "vitest";

d3("the guide steps aside for keyboard focus", () => {
  const caja = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height });

  i3("knows when the mascot would sit on top of the focused element", () => {
    const mascota = caja(1180, 600, 80, 96);
    e3(seSuperponen(caja(1100, 640, 160, 44), mascota)).toBe(true);
    e3(seSuperponen(caja(1190, 610, 20, 20), mascota)).toBe(true);
  });

  i3("leaves the mascot alone when the focused element is elsewhere or merely next to it", () => {
    const mascota = caja(1180, 600, 80, 96);
    e3(seSuperponen(caja(200, 640, 160, 44), mascota)).toBe(false);
    e3(seSuperponen(caja(1020, 640, 160, 44), mascota)).toBe(false);
    e3(seSuperponen(caja(1180, 696, 80, 40), mascota)).toBe(false);
  });

  i3("ignores elements with no size", () => {
    e3(seSuperponen(caja(1190, 610, 0, 0), caja(1180, 600, 80, 96))).toBe(false);
  });
});
