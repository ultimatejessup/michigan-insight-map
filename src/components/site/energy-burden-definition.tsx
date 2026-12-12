import { MPSC_GOAL_PCT, MPSC_GOAL_SOURCE } from "@/lib/census/burden-guide";

/** One plain-language definition, reused wherever the site first mentions energy burden. */
export function EnergyBurdenDefinition({ showGoal = true }: { showGoal?: boolean }) {
  return (
    <div className="space-y-2 text-sm text-muted-foreground">
      <p>
        <strong className="text-foreground">Energy burden</strong> is the share of a household’s
        income that goes to home energy: electricity, natural gas and other fuels such as propane or
        fuel oil. A household that earns $40,000 a year and spends $2,400 on energy has an energy
        burden of 6%. It leaves out gasoline and other transportation costs.
      </p>
      {showGoal ? (
        <p>
          <strong className="text-foreground">The state’s goal:</strong> in June 2026 the Michigan
          Public Service Commission set a goal of no more than {MPSC_GOAL_PCT}% of income on energy
          for income-constrained households (4% for electricity and 2% for natural gas).{" "}
          <a
            href={MPSC_GOAL_SOURCE.url}
            target="_blank"
            rel="noreferrer"
            className="rounded text-primary underline underline-offset-2 hover:text-accent-strong"
          >
            Read the announcement
          </a>
          .
        </p>
      ) : null}
    </div>
  );
}
