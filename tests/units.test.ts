import { describe, expect, it } from "vitest";
import { heightFromCm, heightFromFeet, toCm, totalInches, weightFields } from "@/lib/units";

describe("height in feet and inches", () => {
  it("splits centimetres into feet and inches", () => {
    expect(heightFromCm("180")).toEqual({ cm: "180", ft: "5", inch: "10.9" });
  });
  it("rounds a saved height for display", () => {
    expect(heightFromCm(180.34)).toEqual({ cm: "180.3", ft: "5", inch: "11" });
  });
  it("never shows 12 inches", () => {
    expect(heightFromCm("182.87")).toMatchObject({ ft: "6", inch: "0" });
  });
  it("comes back unchanged after being saved in centimetres", () => {
    for (let total = 48; total <= 90; total++) {
      const cm = toCm(total, "imperial");
      expect(heightFromCm(String(cm))).toMatchObject({ ft: String(Math.floor(total / 12)), inch: String(total % 12) });
    }
  });
  it("combines the two boxes, and fills in centimetres", () => {
    expect(totalInches("5", "11")).toBe(71);
    expect(heightFromFeet("5", "11")).toEqual({ cm: "180.3", ft: "5", inch: "11" });
  });
  it("treats a half-filled height as missing", () => {
    expect(totalInches("5", "")).toBeNull();
    expect(totalInches("", "11")).toBeNull();
    expect(heightFromFeet("5", "").cm).toBe("");
  });
});

it("keeps the typed weight and converts the other unit", () => {
  expect(weightFields("80", "metric")).toEqual({ kg: "80", lb: "176.4" });
  expect(weightFields("176", "imperial")).toEqual({ kg: "79.8", lb: "176" });
  expect(weightFields("", "metric")).toEqual({ kg: "", lb: "" });
});
