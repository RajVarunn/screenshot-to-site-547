import { describe, expect, it } from "vitest";
import { numbersIn, parseWhen } from "./presenter";

const now = new Date(2026, 10, 28); // Saturday 28 Nov 2026
const iso = (d: Date | null) =>
  d
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    : null;

describe("parseWhen", () => {
  it.each([
    ["Sure, I'll have them ready by Friday.", "2026-12-04"],
    ["Let's meet again next Thursday to review.", "2026-12-03"],
    ["Let's meet again in two weeks to review the results.", "2026-12-12"],
    ["by the twentieth of January", "2027-01-20"],
    ["by the 20th of January", "2027-01-20"],
    ["due January 5th", "2027-01-05"],
    ["I'll chase the bank today.", "2026-11-28"],
    ["tomorrow morning", "2026-11-29"],
    ["by the end of the month", "2026-11-30"],
    ["on the twenty-first of December", "2026-12-21"],
    ["The headsets cost $2000.", null],
  ])("%s", (text, expected) => {
    expect(iso(parseWhen(text, now))).toBe(expected);
  });
});

describe("numbersIn", () => {
  it("skips ordinals like 20th", () => {
    expect(numbersIn("About 1,200, up from 800 on the 20th")).toEqual([1200, 800]);
  });
});

import { moneyLabel } from "./presenter";
describe("moneyLabel", () => {
  it.each([
    ["The design vendor quoted us $40,000 for the onboarding screens.", "Onboarding screens"],
    ["The headsets will cost about $2000 for the whole batch.", "Headsets"],
    ["We spent $5,000 on posters.", "Posters"],
  ])("%s", (text, expected) => expect(moneyLabel(text)).toBe(expected));
});
