import { describe, expect, it } from "vitest";
import { showLimit, showMoreHref } from "./show-more";

describe("Lange Listen", () => {
  it("nimmt nur sinnvolle Werte an", () => {
    expect(showLimit(undefined, 50)).toBe(50);
    expect(showLimit("100", 50)).toBe(100);
    for (const bad of ["abc", "-5", "10", "1.5", "", "Infinity"]) expect(showLimit(bad, 50), bad).toBe(50);
    expect(showLimit("999999", 50, 1000)).toBe(1000);
    expect(showLimit(["150", "3"], 50)).toBe(150);
  });
  it("behält die übrigen Filter", () => {
    expect(showMoreHref("/events", { tab: "past", kind: null, q: "" }, 60)).toBe("/events?tab=past&show=60");
  });
});
