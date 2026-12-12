// Run with: bun test tests/burden-guide.test.ts
import { describe, expect, test } from "bun:test";
import {
  bracketKeyForPercent,
  goalComparison,
  goalPhrase,
  percentOfPoverty,
  personalBurden,
  povertyGuideline,
  rankCounties,
  yardstickFor,
  yardstickSentence,
} from "../src/lib/census/burden-guide";
import { parseBurdenRows } from "../src/lib/census/energy-burden";

const mk = (county: string, bracket: string, pct: string) => ({
  fpl_bracket: bracket,
  estimated_households: 10,
  avg_annual_household_income: "50000",
  avg_annual_energy_cost: "2000",
  energy_burden_pct: pct,
  data_year: 2022,
  source_url: "https://data.openei.org/submissions/6219",
  source_document: "DOE LEAD",
  geographies: { name: county },
});

describe("poverty guideline helpers", () => {
  test("uses the 2026 table and the per-person add-on above 8", () => {
    expect(povertyGuideline(1)).toBe(15960);
    expect(povertyGuideline(4)).toBe(33000);
    expect(povertyGuideline(9)).toBe(55720 + 5680);
    expect(povertyGuideline(0)).toBeNull();
    expect(povertyGuideline(2.5)).toBeNull();
  });
  test("percent of poverty and bracket edges", () => {
    expect(percentOfPoverty(33000, 4)).toBe(100);
    expect(percentOfPoverty(-1, 4)).toBeNull();
    expect(bracketKeyForPercent(99.9)).toBe("0-100%");
    expect(bracketKeyForPercent(100)).toBe("100-150%");
    expect(bracketKeyForPercent(150)).toBe("150-200%");
    expect(bracketKeyForPercent(399.9)).toBe("200-400%");
    expect(bracketKeyForPercent(400)).toBe("400%+");
  });
});

describe("yardstick", () => {
  const map = parseBurdenRows([
    mk("Macomb", "ALL", "2.4"),
    mk("Macomb", "0-100%", "20.0"),
    mk("Macomb", "100-150%", "8.4"),
    mk("Macomb", "150-200%", "6.0"),
    mk("Macomb", "200-400%", "3.7"),
    mk("Macomb", "400%+", "1.7"),
    mk("Alger", "ALL", "5.5"),
    mk("Alger", "0-100%", "5.0"),
    mk("Leelanau", "ALL", "1.8"),
  ]);
  test("exactly 6.0% is not above the goal", () => {
    const y = yardstickFor(map.get("macomb")!);
    expect(y.aboveGoal).toEqual(["Below the poverty line", "100–150% of the poverty line"]);
    expect(y.withinGoal).toContain("150–200% of the poverty line");
    expect(yardstickSentence(y)).toContain("under the goal, but that average hides");
  });
  test("a county with every bracket within the goal says so without promising anything", () => {
    const y = yardstickFor(map.get("alger")!);
    expect(yardstickSentence(y)).toContain("Individual households can still be above it");
  });
  test("a county with no bracket rows does not invent a reading", () => {
    expect(yardstickSentence(yardstickFor(map.get("leelanau")!))).toContain("not available");
  });
});

describe("ranking and personal share", () => {
  test("sorts stored county figures and skips counties without one", () => {
    const map = parseBurdenRows([
      mk("A", "ALL", "3.0"),
      mk("B", "ALL", "5.5"),
      mk("C", "ALL", "1.8"),
      mk("D", "0-100%", "9"),
    ]);
    expect(rankCounties(map).map((r) => r.county)).toEqual(["B", "A", "C"]);
    expect(rankCounties(map, "low-first")[0]!.county).toBe("C");
    expect(rankCounties(null)).toEqual([]);
  });
  test("personal share uses only the resident's own entries", () => {
    expect(personalBurden(200, 40000)?.sharePct).toBeCloseTo(6, 5);
    expect(personalBurden(200, 40000)?.status).toBe("at-or-below");
    expect(personalBurden(250, 40000)?.status).toBe("above");
    expect(personalBurden(100, 0)).toBeNull();
  });
});

describe("goal wording", () => {
  test("says below when clearly below, at when it rounds to 6.0, above otherwise", () => {
    expect(goalComparison(1.4)).toBe("below");
    expect(goalComparison(5.96)).toBe("at");
    expect(goalComparison(6.04)).toBe("at");
    expect(goalComparison(6.06)).toBe("above");
    expect(goalPhrase(1.4)).toBe("below the 6% goal");
    expect(goalPhrase(6)).toBe("right at the 6% goal");
    expect(goalPhrase(8.4)).toBe("above the 6% goal");
    expect(personalBurden(150, 125000)?.comparison).toBe("below");
  });
});
