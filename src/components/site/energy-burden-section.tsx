import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { burdenForCounty, fetchEnergyBurden } from "@/lib/census/energy-burden";
import {
  BRACKET_LABEL,
  MPSC_GOAL_PCT,
  goalStatus,
  rankCounties,
  yardstickFor,
  yardstickSentence,
} from "@/lib/census/burden-guide";
import { IncomeBandFinder, type FinderState } from "./income-band-finder";
import { ACS_SOURCE, fetchCountyProfiles, profileForCounty } from "@/lib/census/county-profile";
import { SourceLine } from "./source-line";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const nf = new Intl.NumberFormat("en-US");

type Props = {
  county: string | null;
  place: string;
  onCountySelect: (county: string | null) => void;
  finder: FinderState;
  onFinderChange: (s: FinderState) => void;
};

const SHOW_FIRST = 10;

export function EnergyBurdenSection({
  county,
  place,
  onCountySelect,
  finder,
  onFinderChange,
}: Props) {
  const [band, setBand] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const query = useQuery({
    queryKey: ["energy-burden"],
    queryFn: ({ signal }) => fetchEnergyBurden(signal),
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
  const profileQuery = useQuery({
    queryKey: ["county-profiles"],
    queryFn: ({ signal }) => fetchCountyProfiles(signal),
    staleTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
  const profile = profileQuery.data ? profileForCounty(profileQuery.data, county) : null;
  const data = query.data ? burdenForCounty(query.data, county) : null;
  const source = data?.sourceUrl
    ? {
        label: "DOE Low-Income Energy Affordability Data (LEAD) Tool, 2022 update",
        url: data.sourceUrl,
      }
    : null;

  return (
    <section
      id="energy-burden"
      aria-label="Energy burden"
      className="scroll-mt-24 rounded-lg border bg-surface p-4"
    >
      <h3 className="font-display text-base font-bold">Energy burden in {place}</h3>
      {county === null ? (
        <StatewideOverview
          ranked={rankCounties(query.data)}
          loading={query.isPending}
          onSelect={onCountySelect}
          showAll={showAll}
          onToggle={() => setShowAll((v) => !v)}
          source={
            query.data
              ? {
                  label: "DOE Low-Income Energy Affordability Data (LEAD) Tool, 2022 update",
                  url: [...query.data.values()].find((c) => c.sourceUrl)?.sourceUrl ?? "",
                }
              : null
          }
        />
      ) : query.isPending ? (
        <p role="status" className="mt-1 text-sm text-muted-foreground">
          Loading energy burden…
        </p>
      ) : !data || data.all?.burdenPct == null ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            The energy burden figure for {county} County is not available right now. No figure is
            shown until it can be read with its source.
          </p>
          <SourceLine source={null} />
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            Households in {county} County spend about{" "}
            <strong className="font-display text-xl text-primary">
              {data.all.burdenPct.toFixed(1)}%
            </strong>{" "}
            of their income on home energy: electricity, natural gas and other fuels such as propane
            or fuel oil.
            {data.all.avgEnergyCost !== null && data.all.avgIncome !== null
              ? ` That is an average of ${usd.format(data.all.avgEnergyCost)} a year on energy for an average household income of ${usd.format(data.all.avgIncome)}.`
              : ""}
          </p>
          {data.brackets.length > 0 && (
            <p className="mt-3 rounded-md border-l-4 border-primary bg-card p-3 text-sm">
              <strong>Against the state’s {MPSC_GOAL_PCT}% goal.</strong>{" "}
              {yardstickSentence(yardstickFor(data))}
            </p>
          )}
          {data.brackets.length > 0 && (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Energy burden by household income level</caption>
                <thead>
                  <tr className="border-b text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="py-1 pr-3 font-semibold">
                      Household income
                    </th>
                    <th scope="col" className="py-1 pr-3 font-semibold">
                      Share of income on energy
                    </th>
                    <th scope="col" className="py-1 pr-3 font-semibold">
                      Households
                    </th>
                    <th scope="col" className="py-1 font-semibold">
                      Versus {MPSC_GOAL_PCT}% goal
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.brackets.map((b) => (
                    <tr
                      key={b.bracket}
                      className={`border-b last:border-0 ${band === b.bracket ? "bg-accent/20" : ""}`}
                      aria-current={band === b.bracket ? "true" : undefined}
                    >
                      <th scope="row" className="py-1 pr-3 font-medium">
                        {BRACKET_LABEL[b.bracket] ?? b.bracket}
                      </th>
                      <td className="py-1 pr-3 font-semibold text-primary">
                        {b.burdenPct === null ? "Not available" : `${b.burdenPct.toFixed(1)}%`}
                      </td>
                      <td className="py-1 pr-3">
                        {b.households === null ? "Not available" : nf.format(b.households)}
                      </td>
                      <td className="py-1 text-xs font-semibold">
                        {goalStatus(b.burdenPct) === "above"
                          ? "Above goal"
                          : goalStatus(b.burdenPct) === "at-or-below"
                            ? "At or below"
                            : "Not available"}
                        {band === b.bracket ? " · your row" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Modeled estimates for {data.dataYear}, not what any one household pays. Income levels
            are measured against the federal poverty line. The goal applies to income-constrained
            households and counts electricity and natural gas; these figures also include other
            fuels, so read the comparison as a guide.
          </p>
          <SourceLine source={source} />
          <div className="mt-4">
            <IncomeBandFinder
              idPrefix="county"
              county={county}
              onCountyChange={onCountySelect}
              state={finder}
              onStateChange={onFinderChange}
              onBandChange={setBand}
            />
          </div>
          {profile && profile.blackSharePct !== null && (
            <div className="mt-3 border-t pt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Read alongside
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Black residents are{" "}
                <strong className="font-display text-base text-primary">
                  {profile.blackSharePct.toFixed(1)}%
                </strong>{" "}
                of the population of {data.county} County (Census ACS, data year {profile.dataYear}
                ). This is shown next to the burden figures for context. Energy burden is not
                published by race for counties, so these two numbers are not combined.
              </p>
              <SourceLine source={ACS_SOURCE} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

function StatewideOverview({
  ranked,
  loading,
  onSelect,
  showAll,
  onToggle,
  source,
}: {
  ranked: ReturnType<typeof rankCounties>;
  loading: boolean;
  onSelect: (county: string) => void;
  showAll: boolean;
  onToggle: () => void;
  source: { label: string; url: string } | null;
}) {
  if (loading) {
    return (
      <p role="status" className="mt-1 text-sm text-muted-foreground">
        Loading county energy burden…
      </p>
    );
  }
  if (ranked.length === 0) {
    return (
      <p className="mt-1 text-sm text-muted-foreground">
        Select a county on the map to see the share of household income spent on energy there.
        County figures are not available right now.
      </p>
    );
  }
  const shown = showAll ? ranked : ranked.slice(0, SHOW_FIRST);
  return (
    <>
      <p className="mt-1 text-sm text-muted-foreground">
        The data behind this page gives county figures, not one statewide number. Here are the
        counties from the largest share of income spent on energy to the smallest. Choose one to see
        its income levels compared with the state’s {MPSC_GOAL_PCT}% goal.
      </p>
      <ol className="mt-3 divide-y rounded-md border bg-card text-sm">
        {shown.map((r, i) => (
          <li key={r.county}>
            <button
              type="button"
              onClick={() => onSelect(r.county)}
              className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-surface"
            >
              <span>
                <span className="mr-2 text-xs text-muted-foreground">{i + 1}</span>
                {r.county} County
              </span>
              <span className="font-semibold text-primary">{r.burdenPct.toFixed(1)}%</span>
            </button>
          </li>
        ))}
      </ol>
      {ranked.length > SHOW_FIRST ? (
        <button
          type="button"
          onClick={onToggle}
          className="mt-2 rounded-md border border-input px-3 py-1 text-sm font-semibold text-primary hover:bg-card"
        >
          {showAll ? "Show fewer" : `Show all ${ranked.length} counties`}
        </button>
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground">
        Share of income that all households in the county spend on home energy. Modeled estimates
        for {ranked[0]!.dataYear}, not what any one household pays.
      </p>
      {source && source.url ? <SourceLine source={source} /> : null}
    </>
  );
}
