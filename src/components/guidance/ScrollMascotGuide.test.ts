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
