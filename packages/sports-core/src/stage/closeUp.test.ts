import { expect, it } from "vitest";
import { ask, usesGlasses, magnified } from "./closeUp";

it("distinguishes the lean from binoculars and limits the lens at both ends", () => {
  const normal = { asked: 1 };
  const lean = ask(normal, 1.4);
  expect(usesGlasses(lean)).toBe(false);
  expect(magnified(lean)).toBeCloseTo(1.4);
  const glasses = ask(lean, 1.00001);
  expect(usesGlasses(glasses)).toBe(true);
  expect(magnified(glasses)).toBeCloseTo(2.8);
  const full = ask(glasses, 100);
  expect(magnified(full)).toBeCloseTo(8);
  expect(ask(full, 0.001)).toEqual(normal);
  expect(usesGlasses(ask(glasses, 0.99))).toBe(false);
});
