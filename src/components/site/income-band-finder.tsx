import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { counties } from "@/data/utility-data";
import { burdenForCounty, fetchEnergyBurden } from "@/lib/census/energy-burden";
import {
  BRACKET_LABEL,
  MPSC_GOAL_PCT,
  POVERTY_SOURCE,
  POVERTY_YEAR,
  bracketKeyForPercent,
  goalStatus,
  percentOfPoverty,
  personalBurden,
  povertyGuideline,
} from "@/lib/census/burden-guide";
import { SourceLine } from "./source-line";

export type FinderState = {
  size: string;
  income: string;
  period: "year" | "month";
  spend: string;
};

export function useFinderState() {
  return useState<FinderState>({ size: "", income: "", period: "year", spend: "" });
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const toNumber = (s: string): number | null => {
  const n = Number(s.replace(/[$,\s]/g, ""));
  return s.trim() !== "" && Number.isFinite(n) ? n : null;
};

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

type Props = {
  county: string | null;
  onCountyChange: (county: string | null) => void;
  state: FinderState;
  onStateChange: (s: FinderState) => void;
  /** Called with the LEAD bracket key (or null) so the table can highlight the matching row. */
  onBandChange?: (bracket: string | null) => void;
  /** Where "See the table" goes. On the tracker the table is on the same page. */
  tableLink?: "same-page" | "tracker";
  idPrefix: string;
};

/**
 * "Find your income band": income and household size -> percent of the federal poverty guideline ->
 * the matching row of the county energy burden table. Everything is computed in the browser from
 * the resident's own entries and the stored LEAD rows. Nothing is sent or saved.
 */
export function IncomeBandFinder({
  county,
  onCountyChange,
  state,
  onStateChange,
  onBandChange,
  tableLink = "same-page",
  idPrefix,
}: Props) {
  const query = useQuery({
    queryKey: ["energy-burden"],
    queryFn: ({ signal }) => fetchEnergyBurden(signal),
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
  const set = (patch: Partial<FinderState>) => onStateChange({ ...state, ...patch });

  const result = useMemo(() => {
    const size = toNumber(state.size);
    const rawIncome = toNumber(state.income);
    if (size === null || rawIncome === null || rawIncome <= 0) return null;
    const annual = state.period === "month" ? rawIncome * 12 : rawIncome;
    const guideline = povertyGuideline(size);
    const pct = percentOfPoverty(annual, size);
    if (guideline === null || pct === null) return null;
    const bracket = bracketKeyForPercent(pct);
    const data = query.data ? burdenForCounty(query.data, county) : null;
    const row = data?.brackets.find((b) => b.bracket === bracket) ?? null;
    const spend = toNumber(state.spend);
    return {
      annual,
      guideline,
      pct,
      bracket,
      data,
      row,
      mine: spend !== null ? personalBurden(spend, annual) : null,
    };
  }, [state, county, query.data]);

  // Let the table highlight the matching row.
  const bracket = result?.bracket ?? null;
  useEffect(() => {
    onBandChange?.(bracket);
    return () => onBandChange?.(null);
  }, [bracket, onBandChange]);

  return (
    <div className="rounded-lg border bg-surface p-4">
      <h3 className="font-display text-base font-bold">Find your income band</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Energy burden depends on income. Enter your household size and income to see which row of
        the county table describes households like yours.
      </p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor={`${idPrefix}-county`}>County</Label>
          <select
            id={`${idPrefix}-county`}
            value={county ?? ""}
            onChange={(e) => onCountyChange(e.target.value === "" ? null : e.target.value)}
            className={selectClass}
          >
            <option value="">Choose a county</option>
            {counties.map((c) => (
              <option key={c.fips} value={c.name}>
                {c.name} County
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-size`}>People in your household</Label>
          <select
            id={`${idPrefix}-size`}
            value={state.size}
            onChange={(e) => set({ size: e.target.value })}
            className={selectClass}
          >
            <option value="">Choose</option>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-income`}>Household income before taxes</Label>
          <div className="flex gap-2">
            <Input
              id={`${idPrefix}-income`}
              inputMode="decimal"
              autoComplete="off"
              placeholder="e.g. 42000"
              value={state.income}
              onChange={(e) => set({ income: e.target.value })}
            />
            <select
              aria-label="Income period"
              value={state.period}
              onChange={(e) => set({ period: e.target.value as "year" | "month" })}
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            >
              <option value="year">a year</option>
              <option value="month">a month</option>
            </select>
          </div>
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-spend`}>Electric + gas you pay a month (optional)</Label>
          <Input
            id={`${idPrefix}-spend`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="e.g. 210"
            value={state.spend}
            onChange={(e) => set({ spend: e.target.value })}
          />
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Stays on your device. Nothing you type here is sent or saved. A single bill may cover only
        electric or only gas, so add both if you pay both.
      </p>

      {result ? (
        <div role="status" aria-live="polite" className="mt-4 space-y-2 border-t pt-3 text-sm">
          <p>
            Your income is about{" "}
            <strong className="font-display text-base text-primary">
              {Math.round(result.pct)}%
            </strong>{" "}
            of the {POVERTY_YEAR} federal poverty guideline for your household size (
            {usd.format(result.guideline)} a year). That puts you in the{" "}
            <strong>{BRACKET_LABEL[result.bracket]}</strong> row.
            {[100, 150, 200, 400].some((line) => Math.abs(result.pct - line) < 5)
              ? " You are close to a line between rows, so also read the row next to it."
              : ""}
          </p>
          {county === null ? (
            <p className="text-muted-foreground">
              Choose a county above to see what households in this row spend there.
            </p>
          ) : !result.data ? (
            query.isPending ? (
              <p className="text-muted-foreground">Loading energy burden…</p>
            ) : (
              <p className="text-muted-foreground">
                Energy burden for {county} County is not available right now, so no comparison is
                shown.
              </p>
            )
          ) : result.row?.burdenPct == null ? (
            <p className="text-muted-foreground">
              No figure is stored for this row in {county} County.
            </p>
          ) : (
            <p>
              In {county} County, households in this row spend about{" "}
              <strong className="font-display text-base text-primary">
                {result.row.burdenPct.toFixed(1)}%
              </strong>{" "}
              of their income on home energy, on average.{" "}
              {goalStatus(result.row.burdenPct) === "above"
                ? `That is above the state’s ${MPSC_GOAL_PCT}% goal.`
                : `That is at or below the state’s ${MPSC_GOAL_PCT}% goal.`}{" "}
              <span className="text-muted-foreground">
                Modeled average for {result.data.dataYear}; your own bills may be higher or lower.
              </span>
            </p>
          )}
          {result.mine ? (
            <p>
              The amount you entered, {usd.format(Number(toNumber(state.spend)))} a month, is about{" "}
              <strong className="font-display text-base text-primary">
                {result.mine.sharePct.toFixed(1)}%
              </strong>{" "}
              of your income.{" "}
              {result.mine.status === "above"
                ? `That is above the ${MPSC_GOAL_PCT}% goal.`
                : `That is at or below the ${MPSC_GOAL_PCT}% goal.`}{" "}
              <span className="text-muted-foreground">
                This uses only the numbers you typed. It is not a site figure.
              </span>
            </p>
          ) : null}
          {county !== null ? (
            tableLink === "tracker" ? (
              <p>
                <Link
                  to="/"
                  search={{ county }}
                  hash="energy-burden"
                  className="font-semibold text-primary underline underline-offset-2 hover:text-accent-strong"
                >
                  See the {county} County table
                </Link>
              </p>
            ) : (
              <p>
                <a
                  href="#energy-burden"
                  className="font-semibold text-primary underline underline-offset-2 hover:text-accent-strong"
                >
                  Jump to the {county} County table
                </a>
              </p>
            )
          ) : null}
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          Choose a household size and enter an income to see your row.
        </p>
      )}
      <SourceLine source={POVERTY_SOURCE} />
    </div>
  );
}
