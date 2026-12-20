import { describe, expect, it } from "vitest"
import {
  aqiCategory,
  formatAqi,
  formatPollen,
  formatUv,
  pollenCategory,
  uvCategory,
} from "../../src/lib/air-quality"

describe("air quality categories", () => {
  it("classifies European AQI bands", () => {
    expect(aqiCategory(10, "european")).toBe("Good")
    expect(aqiCategory(55, "european")).toBe("Moderate")
    expect(aqiCategory(120, "european")).toBe("Extremely poor")
  })

  it("classifies US AQI bands", () => {
    expect(aqiCategory(40, "us")).toBe("Good")
    expect(aqiCategory(160, "us")).toBe("Unhealthy")
    expect(aqiCategory(350, "us")).toBe("Hazardous")
  })

  it("maps UV and pollen levels", () => {
    expect(uvCategory(2)).toBe("Low")
    expect(uvCategory(11)).toBe("Extreme")
    expect(uvCategory(10)).toBe("Very high")
    expect(pollenCategory(0)).toBe("None")
    expect(pollenCategory(75)).toBe("High")
  })

  it("formats display strings with em dash for nulls", () => {
    expect(formatAqi(null, "european")).toBe("—")
    expect(formatAqi(25, "european")).toBe("25 · Fair")
    expect(formatUv(4)).toBe("4 · Moderate")
    expect(formatPollen(30, "grass")).toContain("Grass")
    expect(formatPollen(null, null)).toBe("—")
  })
})