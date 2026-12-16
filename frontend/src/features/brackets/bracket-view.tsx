import { Badge } from "@/components/ui/badge";
import { ScrollRegion } from "@/components/layout/scroll-region";

type MatchRow = {
  round: number;
  order: number;
  competitorAName: string | null;
  competitorBName: string | null;
  winnerName: string | null;
  status: string;
  resultMethod?: string;
};

function computeRoundRobinSummary(matches: MatchRow[]) {
  const stats = new Map<string, { name: string; played: number; wins: number; losses: number }>();
  const touch = (name: string | null) => {
    if (!name) return;
    if (!stats.has(name)) stats.set(name, { name, played: 0, wins: 0, losses: 0 });
  };
  for (const m of matches) {
    touch(m.competitorAName);
    touch(m.competitorBName);
    if (m.status === "COMPLETED" && m.competitorAName && m.competitorBName && m.winnerName) {
      const a = stats.get(m.competitorAName)!;
      const b = stats.get(m.competitorBName)!;
      a.played += 1;
      b.played += 1;
      if (m.winnerName === m.competitorAName) {
        a.wins += 1;
        b.losses += 1;
      } else if (m.winnerName === m.competitorBName) {
        b.wins += 1;
        a.losses += 1;
      }
    }
  }
  return [...stats.values()].sort((x, y) => y.wins - x.wins || x.losses - y.losses || x.name.localeCompare(y.name));
}

export function BracketView({
  matches,
  roundsCount,
  format = "SINGLE_ELIMINATION",
}: {
  matches: MatchRow[];
  roundsCount: number;
  format?: "SINGLE_ELIMINATION" | "ROUND_ROBIN";
}) {
  const rounds = Array.from({ length: roundsCount }, (_, round) => ({
    round,
    matches: matches.filter((m) => m.round === round).sort((a, b) => a.order - b.order),
  }));

  if (format === "ROUND_ROBIN") {
    const standings = computeRoundRobinSummary(matches);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant="outline">Round Robin · {roundsCount} rounds</Badge>
          <span className="text-xs text-muted-foreground">Every athlete faces every other athlete once</span>
        </div>

        {standings.length > 0 ? (
          <div className="overflow-x-auto border-2 border-black bg-white">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b-2 border-black bg-black text-white uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">Athlete</th>
                  <th className="px-3 py-2 text-right">Played</th>
                  <th className="px-3 py-2 text-right">Wins</th>
                  <th className="px-3 py-2 text-right">Losses</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {standings.map((row, idx) => (
                  <tr key={row.name} className={idx === 0 && row.wins > 0 ? "bg-brand-red/10 font-semibold" : ""}>
                    <td className="px-3 py-2 tabular-nums">{idx + 1}</td>
                    <td className="px-3 py-2">{row.name}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{row.played}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{row.wins}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{row.losses}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        <ScrollRegion label="Swipe to see all rounds" className="pb-2">
          <div className="flex min-w-max gap-5">
            {rounds.map((r) => (
              <div key={r.round} className="flex flex-col gap-3">
                <p className="text-center text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Round {r.round + 1}
                </p>
                <div className="flex flex-col gap-3">
                  {r.matches.map((m) => (
                    <div key={`${m.round}-${m.order}`} className="manga-panel w-52 p-3 text-sm sm:w-56">
                      <div className={m.winnerName && m.winnerName === m.competitorAName ? "font-medium" : ""}>
                        {m.competitorAName ?? (m.status === "BYE" ? "BYE" : "TBD")}
                        {m.winnerName === m.competitorAName && m.competitorAName && (
                          <span className="ml-2 text-xs text-brand-gold">W</span>
                        )}
                      </div>
                      <div className="my-1.5 h-px bg-black/10" />
                      <div className={m.winnerName && m.winnerName === m.competitorBName ? "font-medium" : ""}>
                        {m.competitorBName ?? (m.status === "BYE" ? "BYE" : "TBD")}
                        {m.winnerName === m.competitorBName && m.competitorBName && (
                          <span className="ml-2 text-xs text-brand-gold">W</span>
                        )}
                      </div>
                      <Badge variant="outline" className="mt-2 text-xs">
                        {m.status.replace("_", " ")}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </ScrollRegion>
      </div>
    );
  }

  const roundLabel = (round: number) => {
    const remaining = roundsCount - round;
    if (remaining === 1) return "Final";
    if (remaining === 2) return "Semi-finals";
    if (remaining === 3) return "Quarter-finals";
    return `Round of ${2 ** (remaining + 1)}`;
  };

  return (
    <ScrollRegion label="Swipe to see later rounds" className="pb-2">
      <div className="flex min-w-max gap-6 sm:gap-8">
        {rounds.map((r) => (
          <div key={r.round} className="flex flex-col justify-center gap-4">
            <p className="text-center text-xs uppercase tracking-widest text-muted-foreground">{roundLabel(r.round)}</p>
            <div className="flex flex-1 flex-col justify-around gap-6">
              {r.matches.map((m) => {
                const isBye = m.status === "BYE";
                return (
                  <div key={`${m.round}-${m.order}`} className="manga-panel w-52 p-3 text-sm sm:w-56">
                    <div className={m.winnerName && m.winnerName === m.competitorAName ? "font-medium" : ""}>
                      {m.competitorAName ?? (isBye ? "BYE" : "TBD")}
                      {m.winnerName === m.competitorAName && m.competitorAName && (
                        <span className="ml-2 text-xs text-brand-gold">{isBye ? "ADV" : "W"}</span>
                      )}
                    </div>
                    <div className="my-1.5 h-px bg-black/10" />
                    <div className={m.winnerName && m.winnerName === m.competitorBName ? "font-medium" : ""}>
                      {m.competitorBName ?? (isBye ? "BYE" : "TBD")}
                      {m.winnerName === m.competitorBName && m.competitorBName && (
                        <span className="ml-2 text-xs text-brand-gold">{isBye ? "ADV" : "W"}</span>
                      )}
                    </div>
                    <Badge variant="outline" className="mt-2 text-xs">
                      {isBye
                        ? m.winnerName
                          ? `BYE · ${m.winnerName} advances`
                          : "BYE · Auto-advance"
                        : m.status.replace("_", " ")}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </ScrollRegion>
  );
}
