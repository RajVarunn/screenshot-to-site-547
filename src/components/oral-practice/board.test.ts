import { describe, expect, it } from "vitest";
import { moneyIn } from "./board";

describe("moneyIn", () => {
  it.each([
    ["The design vendor quoted us $40,000 for the screens.", 40000],
    ["The headsets will cost about $2000 for the whole batch.", 2000],
    ["We spent $2.5 million on marketing.", 2500000],
    ["It's about $40k all in.", 40000],
    ["That's 300 dollars per class.", 300],
    ["About 1200 users signed up.", null],
    ["We meet on the 20th of January.", null],
  ])("%s", (text, expected) => {
    expect(moneyIn(text)).toBe(expected);
  });
});
