import { expect, it } from "vitest";
import { focusOffset } from "./exhibitionFocus";

it("uses the shorter layout viewport while the phone is resizing", () => {
  const swap = { top: 644.75, bottom: 708.75 };
  expect(focusOffset(swap, 97, 680, { offsetTop: 0, height: 844 })).toBe(288.25);
});

it("keeps a margin below the sticky header and above the keyboard", () => {
  const keyboard = { offsetTop: 40, height: 400 };
  expect(focusOffset({ top: 100, bottom: 144 }, 97, 680, keyboard)).toBe(-146.5);
  expect(focusOffset({ top: 400, bottom: 444 }, 97, 680, keyboard)).toBe(153.5);
  expect(focusOffset({ top: 105, bottom: 432 }, 97, 680, keyboard)).toBe(0);
});

it("respects a panned viewport and falls back to the layout height without one", () => {
  const field = { top: 120, bottom: 180 };
  expect(focusOffset(field, 63, 680, { offsetTop: 140, height: 300 })).toBe(-140);
  expect(focusOffset(field, 63, 680, null)).toBe(0);
});
