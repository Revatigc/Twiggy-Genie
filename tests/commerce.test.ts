import { describe, expect, it } from "vitest";
import type { User } from "@prisma/client";
import { distanceKm, travelMinutes, validateDish } from "../src/lib/commerce";
describe("distance and delivery estimate helpers", () => {
  it("uses haversine distance in kilometres", () => { expect(distanceKm(12.9716, 77.5946, 12.9716, 77.5946)).toBe(0); expect(distanceKm(12.9716, 77.5946, 19.076, 72.8777)).toBeGreaterThan(800); });
  it("converts travel distance using 20 km/h and rounds up", () => { expect(travelMinutes(0)).toBe(0); expect(travelMinutes(10)).toBe(30); expect(travelMinutes(1)).toBe(3); });
});
describe("server-side food guardrails", () => {
  const diner = (diet: string, allergens: string[]) => ({ diet, allergens } as User);
  it("rejects non-vegetarian dishes for a vegetarian profile", () => { expect(() => validateDish({ vegType: "nonveg", jainFriendly: false, allergens: ["egg"] }, diner("veg", []))).toThrow(/not vegetarian/i); });
  it("requires explicit Jain compatibility", () => { expect(() => validateDish({ vegType: "veg", jainFriendly: false, allergens: ["dairy"] }, diner("jain", []))).toThrow(/Jain compatibility/i); });
  it("blocks matching allergens and missing allergen metadata", () => { expect(() => validateDish({ vegType: "veg", jainFriendly: true, allergens: ["peanut"] }, diner("veg", ["peanuts"]))).toThrow(/allergen/i); expect(() => validateDish({ vegType: "veg", jainFriendly: true, allergens: [] }, diner("veg", ["peanut"]))).toThrow(/missing/i); });
  it("allows egg dishes for an eggetarian profile when declared allergens do not conflict", () => { expect(() => validateDish({ vegType: "egg", jainFriendly: false, allergens: ["gluten"] }, diner("eggetarian", []))).not.toThrow(); });
});
