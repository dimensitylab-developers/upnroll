import { Trophy } from "lucide-react";
import { ScrollRegion } from "@/components/layout/scroll-region";
import { cn } from "@/lib/utils";

export type BracketMatchRow = {
  round: number;
  order: number;
  competitorAName: string | null;
  competitorBName: string | null;
  winnerName: string | null;
  status: string;
  resultMethod?: string;
};

/** Fixed card + base slot metrics keep orthogonal connector lines mathematically exact across every round. */
const CARD_HEIGHT_PX = 104;
const BASE_SLOT_PX = 128; // 104px card + 24px breathing space
const CONNECTOR_HALF_PX = 20; // horizontal stub length on each side of the vertical spine

export function getRoundLabel(round: number, roundsCount: number): string {
  const remaining = roundsCount - round;
  if (remaining === 1) return "Final";
  if (remaining === 2) return "Semi-finals";
  if (remaining === 3) return "Quarter-finals";
  return `Round of ${2 ** remaining}`;
}

export function getMatchTag(round: number, roundsCount: number, index: number): string {
  const remaining = roundsCount - round;
  if (remaining === 1) return "FINAL";
  if (remaining === 2) return `SF${index + 1}`;
  if (remaining === 3) return `QF${index + 1}`;
  return `R${round + 1}·M${index + 1}`;
}

export function formatStatusBadge(status: string, resultMethod?: string): {
  label: string;
  className: string;
} {
  if (status === "BYE") {
    return {
      label: "BYE · ADV",
      className: "border-black/25 bg-[#f3efe8] text-black/70",
    };
  }
  if (status === "LIVE") {
    return {
      label: "LIVE",
      className: "border-black bg-brand-red text-white",
    };
  }
  if (status === "COMPLETED") {
    const method = resultMethod?.trim();
    const shortMethod =
      method && method.toUpperCase() !== "BYE" && method.toUpperCase() !== "NONE"
        ? ` · ${method.replace(/_/g, " ").toUpperCase()}`
        : "";
    return {
      label: `DONE${shortMethod}`,
      className: "border-emerald-800/40 bg-emerald-50 text-emerald-900",
    };
  }
  if (status === "DELAYED") {
    return {
      label: "DELAYED",
      className: "border-amber-700/40 bg-amber-50 text-amber-900",
    };
  }
  return {
    label: status.replace(/_/g, " "),
    className: "border-black/20 bg-neutral-100 text-black/65",
  };
}

export function getBracketSummary(matches: BracketMatchRow[], roundsCount: number) {
  const playable = matches.filter((m) => m.status !== "BYE");
  const completed = playable.filter((m) => m.status === "COMPLETED").length;
  const live = playable.filter((m) => m.status === "LIVE").length;
  const byeCount = matches.filter((m) => m.status === "BYE").length;
  const finalMatch = matches.find((m) => m.round === roundsCount - 1);
  const championName =
    finalMatch && finalMatch.status === "COMPLETED" && finalMatch.winnerName
      ? finalMatch.winnerName
      : null;
  return {
    totalPlayable: playable.length,
    completed,
    live,
    byeCount,
    championName,
  };
}

function computeRoundRobinSummary(matches: BracketMatchRow[]) {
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

function FighterRow({
  name,
  isByeSlot,
  isWinner,
  isLoser,
  isByeMatch,
  isFinal,
}: {
  name: string | null;
  isByeSlot: boolean;
  isWinner: boolean;
  isLoser: boolean;
  isByeMatch: boolean;
  isFinal?: boolean;
}) {
  const empty = !name;
  return (
    <div
      className={cn(
        "flex h-[34px] items-center justify-between gap-2 px-2.5 text-[13px]",
        isWinner
          ? isFinal
            ? "bg-amber-50 font-bold text-black"
            : "bg-brand-red/[0.08] font-bold text-black"
          : isLoser
            ? "bg-white text-black/45"
            : empty
              ? "bg-neutral-50/70 italic text-black/40"
              : "bg-white font-medium text-black"
      )}
    >
      <span className="truncate">{name ?? (isByeSlot ? "BYE" : "TBD")}</span>
      {isWinner ? (
        <span
          className={cn(
            "shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider",
            isByeMatch
              ? "border border-black/30 bg-white text-black"
              : isFinal
                ? "border border-black bg-amber-400 text-black"
                : "bg-brand-red text-white"
          )}
        >
          {isByeMatch ? "ADV" : isFinal ? "CHAMP" : "WIN"}
        </span>
      ) : null}
    </div>
  );
}

function MatchCard({
  match,
  tag,
  isFinal = false,
  className,
}: {
  match: BracketMatchRow;
  tag: string;
  isFinal?: boolean;
  className?: string;
}) {
  const isBye = match.status === "BYE";
  const isLive = match.status === "LIVE";
  const isCompleted = match.status === "COMPLETED";
  const hasWinner = Boolean(match.winnerName);
  const aIsWinner = hasWinner && match.winnerName === match.competitorAName;
  const bIsWinner = hasWinner && match.winnerName === match.competitorBName;
  const badge = formatStatusBadge(match.status, match.resultMethod);

  return (
    <div
      style={{ height: `${CARD_HEIGHT_PX}px` }}
      className={cn(
        "relative flex w-56 shrink-0 flex-col overflow-hidden rounded-md border-2 bg-white shadow-[3px_3px_0_0_#000] sm:w-60",
        isFinal
          ? "border-black shadow-[4px_4px_0_0_#c8102e]"
          : isLive
            ? "border-brand-red shadow-[3px_3px_0_0_#c8102e]"
            : "border-black",
        className
      )}
    >
      {/* Compact Match Header Bar */}
      <div
        className={cn(
          "flex h-[32px] shrink-0 items-center justify-between gap-2 border-b border-black/15 px-2.5",
          isFinal ? "bg-black text-white" : isLive ? "bg-brand-red/10 text-black" : "bg-[#faf8f5] text-black"
        )}
      >
        <span
          className={cn(
            "font-mono text-[10px] font-bold uppercase tracking-wider",
            isFinal ? "text-amber-300" : "text-black/60"
          )}
        >
          {tag}
        </span>
        <span
          className={cn(
            "inline-flex max-w-[140px] items-center gap-1 truncate rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider",
            isFinal && isCompleted ? "border-amber-300/60 bg-amber-400 text-black" : badge.className
          )}
        >
          {isLive ? <span className="size-1.5 rounded-full bg-white" /> : null}
          <span className="truncate">{badge.label}</span>
        </span>
      </div>

      {/* Competitor Rows */}
      <div className="flex flex-1 flex-col divide-y divide-black/12">
        <FighterRow
          name={match.competitorAName}
          isByeSlot={isBye && !match.competitorAName}
          isWinner={aIsWinner}
          isLoser={isCompleted && hasWinner && !aIsWinner}
          isByeMatch={isBye}
          isFinal={isFinal}
        />
        <FighterRow
          name={match.competitorBName}
          isByeSlot={isBye && !match.competitorBName}
          isWinner={bIsWinner}
          isLoser={isCompleted && hasWinner && !bIsWinner}
          isByeMatch={isBye}
          isFinal={isFinal}
        />
      </div>
    </div>
  );
}

export function BracketView({
  matches,
  roundsCount,
  format = "SINGLE_ELIMINATION",
}: {
  matches: BracketMatchRow[];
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
          <span className="inline-flex items-center border-2 border-black bg-white px-2.5 py-1 text-xs font-bold uppercase tracking-wider shadow-[2px_2px_0_0_#000]">
            Round Robin · {roundsCount} rounds
          </span>
          <span className="text-xs font-medium text-muted-foreground">
            Every athlete faces every other athlete once
          </span>
        </div>

        {standings.length > 0 ? (
          <div className="overflow-x-auto border-2 border-black bg-white shadow-[4px_4px_0_0_#000]">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b-2 border-black bg-black text-[11px] uppercase tracking-wider text-white">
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

        <ScrollRegion label="Swipe to see all rounds">
          <div className="min-w-max p-5 sm:p-6">
            <div className="flex gap-6">
              {rounds.map((r) => (
                <div key={r.round} className="flex flex-col gap-3">
                  <div className="border-b-2 border-black/15 pb-2 text-center text-[11px] font-bold uppercase tracking-[0.18em] text-black/70">
                    Round {r.round + 1}
                  </div>
                  <div className="flex flex-col gap-3">
                    {r.matches.map((m, idx) => (
                      <MatchCard
                        key={`${m.round}-${m.order}`}
                        match={m}
                        tag={`R${r.round + 1}·M${idx + 1}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </ScrollRegion>
      </div>
    );
  }

  const summary = getBracketSummary(matches, roundsCount);
  const firstRoundMatches = rounds[0]?.matches.length ?? 1;
  const totalCanvasHeight = Math.max(1, firstRoundMatches) * BASE_SLOT_PX;

  return (
    <ScrollRegion label="Swipe to see later rounds">
      <div className="min-w-max">
        {/* Top Progress & Status Legend Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-black/15 bg-[#faf8f5] px-5 py-3 sm:px-7">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-black/80">
            <span className="tabular-nums">
              {summary.completed}/{summary.totalPlayable} matches completed
            </span>
            {summary.live > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-brand-red">
                <span className="size-2 rounded-full bg-brand-red" />
                {summary.live} live now
              </span>
            ) : null}
            {summary.byeCount > 0 ? (
              <span className="text-black/55">
                {summary.byeCount} BYE{summary.byeCount === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold uppercase tracking-wider text-black/60">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-brand-red" />
              Winner / Decided path
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-emerald-800/40 bg-emerald-50" />
              Done
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-black/25 bg-[#f3efe8]" />
              Bye
            </span>
          </div>
        </div>

        {/* Round Headers Row (padded cleanly inside box — never clipped!) */}
        <div className="flex items-center border-b border-black/10 bg-white px-5 pt-4 pb-2.5 sm:px-7">
          {rounds.map((r) => {
            const isFinalRound = r.round === roundsCount - 1;
            const hasLeft = r.round > 0;
            const hasRight = r.round < roundsCount - 1;
            return (
              <div
                key={`hdr-${r.round}`}
                className="flex shrink-0 items-center"
                style={{
                  paddingLeft: hasLeft ? `${CONNECTOR_HALF_PX}px` : undefined,
                  paddingRight: hasRight ? `${CONNECTOR_HALF_PX}px` : undefined,
                }}
              >
                <p
                  className={cn(
                    "w-56 text-center text-[11px] font-bold uppercase tracking-[0.18em] sm:w-60",
                    isFinalRound ? "text-brand-red" : "text-black/65"
                  )}
                >
                  {getRoundLabel(r.round, roundsCount)}
                  <span className="ml-1.5 font-mono text-[10px] text-black/40">
                    ({r.matches.length})
                  </span>
                </p>
              </div>
            );
          })}
          {summary.championName ? (
            <div className="flex shrink-0 items-center" style={{ paddingLeft: `${CONNECTOR_HALF_PX * 2}px` }}>
              <p className="w-48 text-center text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700">
                Champion
              </p>
            </div>
          ) : null}
        </div>

        {/* Mathematically Aligned Single-Elimination Tree Canvas */}
        <div
          className="flex items-start px-5 py-6 sm:px-7"
          style={{ minHeight: `${totalCanvasHeight + 48}px` }}
        >
          {rounds.map((r) => {
            const slotHeight = BASE_SLOT_PX * 2 ** r.round;
            const isFirst = r.round === 0;
            const isFinalRound = r.round === roundsCount - 1;

            return (
              <div key={r.round} className="flex shrink-0 flex-col">
                {r.matches.map((m, idx) => {
                  const isTopChild = idx % 2 === 0;
                  const hasPairPartner = isTopChild
                    ? idx + 1 < r.matches.length
                    : idx - 1 >= 0;
                  const decided = Boolean(m.winnerName);
                  const lineColor = decided ? "border-brand-red" : "border-black/35";
                  const incomingColor = "border-black/35";
                  const topChildDecided =
                    !isFirst &&
                    Boolean(rounds[r.round - 1]?.matches[idx * 2]?.winnerName);
                  const bottomChildDecided =
                    !isFirst &&
                    Boolean(rounds[r.round - 1]?.matches[idx * 2 + 1]?.winnerName);
                  const incomingHighlighted = topChildDecided || bottomChildDecided;

                  return (
                    <div
                      key={`${m.round}-${m.order}`}
                      className="relative flex items-center"
                      style={{ height: `${slotHeight}px` }}
                    >
                      {/* Left Incoming Horizontal Connector (connects from prior round's spine midpoint) */}
                      {!isFirst ? (
                        <div
                          aria-hidden="true"
                          className={cn(
                            "shrink-0 border-t-2",
                            incomingHighlighted ? "border-brand-red" : incomingColor
                          )}
                          style={{ width: `${CONNECTOR_HALF_PX}px` }}
                        />
                      ) : null}

                      <MatchCard
                        match={m}
                        tag={getMatchTag(r.round, roundsCount, idx)}
                        isFinal={isFinalRound}
                      />

                      {/* Right Outgoing Horizontal Stub + Vertical Spine Joining Pair Into Next Round */}
                      {!isFinalRound ? (
                        <div
                          aria-hidden="true"
                          className="relative h-full shrink-0"
                          style={{ width: `${CONNECTOR_HALF_PX}px` }}
                        >
                          {/* Horizontal stub right from card midpoint */}
                          <span
                            className={cn("absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2", lineColor)}
                          />
                          {/* Vertical spine half connecting this match to its sibling pair */}
                          {hasPairPartner ? (
                            <span
                              className={cn(
                                "absolute right-0 border-r-2",
                                isTopChild ? "top-1/2 bottom-0" : "top-0 bottom-1/2",
                                lineColor
                              )}
                            />
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            );
          })}

          {/* Champion Callout Connected Directly to Final */}
          {summary.championName ? (
            <div
              className="flex shrink-0 items-center"
              style={{ height: `${totalCanvasHeight}px` }}
            >
              <div
                aria-hidden="true"
                className="shrink-0 border-t-2 border-brand-red"
                style={{ width: `${CONNECTOR_HALF_PX * 2}px` }}
              />
              <div className="flex w-48 shrink-0 flex-col items-center rounded-md border-2 border-black bg-black px-4 py-5 text-center text-white shadow-[5px_5px_0_0_#c8102e]">
                <div className="mb-2.5 flex size-11 items-center justify-center rounded-full border-2 border-black bg-amber-400 text-black shadow-[2px_2px_0_0_#fff]">
                  <Trophy className="size-5 stroke-[2.4]" aria-hidden="true" />
                </div>
                <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-300">
                  Champion
                </p>
                <p className="mt-1.5 text-display text-xl font-semibold leading-tight text-white">
                  {summary.championName}
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </ScrollRegion>
  );
}
