// Helpers that help a resident read the stored DOE LEAD energy burden figures.
// Nothing here creates a new data figure: the county numbers come from the stored LEAD rows, the
// 6% goal is the Michigan Public Service Commission's published goal, and the poverty guidelines
// are the published HHS table. The only arithmetic is the resident's own entries (income as a share
// of the poverty guideline, and their own spending as a share of their own income).

import type { CountyBurden } from "./energy-burden";

/** MPSC goal, set June 11, 2026 (Case U-20757): income-constrained customers pay no more than 6% of
 *  household income on energy (4% electric plus 2% natural gas). */
export const MPSC_GOAL_PCT = 6;
export const MPSC_GOAL_SOURCE = {
  label: "Michigan Public Service Commission: energy burden goal (June 11, 2026)",
  url: "https://www.michigan.gov/mpsc/commission/news-releases/2026/06/11/mpsc-sets-goal-to-lower-energy-burden-on-low-income-households",
} as const;

/** 2026 HHS poverty guidelines, 48 contiguous states and D.C. (annual income). */
export const POVERTY_YEAR = 2026;
export const POVERTY_GUIDELINES: Record<number, number> = {
  1: 15_960,
  2: 21_640,
  3: 27_320,
  4: 33_000,
  5: 38_680,
  6: 44_360,
  7: 50_040,
  8: 55_720,
};
export const POVERTY_EXTRA_PERSON = 5_680;
export const POVERTY_SOURCE = {
  label: "HHS ASPE: 2026 poverty guidelines",
  url: "https://aspe.hhs.gov/topics/poverty-economic-mobility/poverty-guidelines",
} as const;

export function povertyGuideline(householdSize: number): number | null {
  if (!Number.isInteger(householdSize) || householdSize < 1 || householdSize > 20) return null;
  if (householdSize <= 8) return POVERTY_GUIDELINES[householdSize] ?? null;
  return POVERTY_GUIDELINES[8]! + (householdSize - 8) * POVERTY_EXTRA_PERSON;
}

/** Income as a percent of the federal poverty guideline for the household size. */
export function percentOfPoverty(annualIncome: number, householdSize: number): number | null {
  const g = povertyGuideline(householdSize);
  if (g === null || !Number.isFinite(annualIncome) || annualIncome < 0) return null;
  return (annualIncome / g) * 100;
}

/** The LEAD bracket key for a percent of poverty. A household exactly at 100%, 150%, 200% or 400%
 *  falls in the higher bracket. */
export function bracketKeyForPercent(pct: number): string {
  if (pct < 100) return "0-100%";
  if (pct < 150) return "100-150%";
  if (pct < 200) return "150-200%";
  if (pct < 400) return "200-400%";
  return "400%+";
}

export const BRACKET_LABEL: Record<string, string> = {
  "0-100%": "Below the poverty line",
  "100-150%": "100–150% of the poverty line",
  "150-200%": "150–200% of the poverty line",
  "200-400%": "200–400% of the poverty line",
  "400%+": "Above 400% of the poverty line",
};

export type GoalStatus = "above" | "at-or-below" | "unknown";

/** Figures are shown to one decimal, so compare the rounded value: 6.04% shows as 6.0% and is "at". */
const oneDecimal = (n: number) => Math.round(n * 10) / 10;

export type GoalComparison = "below" | "at" | "above";

export function goalComparison(pct: number): GoalComparison {
  const r = oneDecimal(pct);
  return r < MPSC_GOAL_PCT ? "below" : r === MPSC_GOAL_PCT ? "at" : "above";
}

export function goalStatus(burdenPct: number | null): GoalStatus {
  if (burdenPct === null) return "unknown";
  return goalComparison(burdenPct) === "above" ? "above" : "at-or-below";
}

/** Plain wording for how a percentage compares with the goal, e.g. "below the 6% goal". */
export function goalPhrase(pct: number): string {
  const c = goalComparison(pct);
  const goal = `${MPSC_GOAL_PCT}% goal`;
  return c === "below"
    ? `below the ${goal}`
    : c === "at"
      ? `right at the ${goal}`
      : `above the ${goal}`;
}

export type Yardstick = {
  county: string;
  countyAvg: number | null;
  countyAvgStatus: GoalStatus;
  /** Bracket labels whose stored average is above the goal, lowest income first. */
  aboveGoal: string[];
  /** Bracket labels whose stored average is at or below the goal. */
  withinGoal: string[];
};

/** Reads the stored county bracket averages against the 6% goal. No new figure is created. */
export function yardstickFor(data: CountyBurden): Yardstick {
  const aboveGoal: string[] = [];
  const withinGoal: string[] = [];
  for (const b of data.brackets) {
    const s = goalStatus(b.burdenPct);
    const label = BRACKET_LABEL[b.bracket] ?? b.bracket;
    if (s === "above") aboveGoal.push(label);
    else if (s === "at-or-below") withinGoal.push(label);
  }
  const countyAvg = data.all?.burdenPct ?? null;
  return {
    county: data.county,
    countyAvg,
    countyAvgStatus: goalStatus(countyAvg),
    aboveGoal,
    withinGoal,
  };
}

/** One plain sentence about this county. Wording changes with the county's own numbers. */
export function yardstickSentence(y: Yardstick): string {
  const goal = `${MPSC_GOAL_PCT}%`;
  const name = `${y.county} County`;
  if (y.aboveGoal.length === 0 && y.withinGoal.length === 0) {
    return `Income-level figures for ${name} are not available, so they cannot be read against the state's ${goal} goal.`;
  }
  if (y.aboveGoal.length === 0) {
    return `In ${name}, the average for every income level is at or below the state's ${goal} goal. Individual households can still be above it.`;
  }
  const avg =
    y.countyAvg === null
      ? ""
      : y.countyAvgStatus === "above"
        ? `The county-wide average (${y.countyAvg.toFixed(1)}%) is already above the goal. `
        : `The county-wide average (${y.countyAvg.toFixed(1)}%) is under the goal, but that average hides the groups below. `;
  const list =
    y.aboveGoal.length === 1
      ? y.aboveGoal[0]!
      : `${y.aboveGoal.slice(0, -1).join(", ")} and ${y.aboveGoal[y.aboveGoal.length - 1]}`;
  return `${avg}In ${name}, the average is above the state's ${goal} goal for: ${list}.`;
}

export type RankedCounty = { county: string; burdenPct: number; dataYear: number };

/** Stored county-wide figures, sorted. This is a sort of stored values, not a new statistic. */
export function rankCounties(
  map: Map<string, CountyBurden> | null | undefined,
  order: "high-first" | "low-first" = "high-first",
): RankedCounty[] {
  if (!map) return [];
  const rows: RankedCounty[] = [];
  for (const c of map.values()) {
    const v = c.all?.burdenPct;
    if (typeof v === "number") rows.push({ county: c.county, burdenPct: v, dataYear: c.dataYear });
  }
  rows.sort((a, b) =>
    order === "high-first"
      ? b.burdenPct - a.burdenPct || a.county.localeCompare(b.county)
      : a.burdenPct - b.burdenPct || a.county.localeCompare(b.county),
  );
  return rows;
}

export type PersonalBurden = { sharePct: number; status: GoalStatus; comparison: GoalComparison };

/** The resident's own entries only: what they pay each month for electricity and gas, over income. */
export function personalBurden(monthlyEnergy: number, annualIncome: number): PersonalBurden | null {
  if (!Number.isFinite(monthlyEnergy) || !Number.isFinite(annualIncome)) return null;
  if (monthlyEnergy < 0 || annualIncome <= 0) return null;
  const sharePct = ((monthlyEnergy * 12) / annualIncome) * 100;
  return { sharePct, status: goalStatus(sharePct), comparison: goalComparison(sharePct) };
}
