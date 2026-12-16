"use client";

import { useState } from "react";
import Link from "next/link";

export type RankingsBoardEntry = {
  rank: number;
  gender: "MALE" | "FEMALE";
  weightBand: string;
  level: "BEGINNER" | "INTERMEDIATE";
  displayName: string;
  slug: string;
  academy: string;
  wins: number;
  losses: number;
  points: number;
  bestTwoPoints?: number;
  carriedPoints?: number;
  superfightEligible?: boolean;
  superfightStatusNote?: string;
};

export type DivisionRankingBoardPage = {
  gender: "MALE" | "FEMALE";
  weightBand: string;
  level: "BEGINNER" | "INTERMEDIATE";
  totalAthletes: number;
  ranked: boolean;
  superfightDivisionStatus?: {
    eligible: boolean;
    eventCounts: { event1: number; event2: number; event3: number };
    reason: string;
  };
  entries: RankingsBoardEntry[];
  hasMore: boolean;
};

export type RankingsLevel = "BEGINNER" | "INTERMEDIATE";

/** Approved weight grid: women -55 / -65 / +65, men -55 / 55-65 / 65-75 / 75-85 / +85. */
const GROUPS: { gender: "FEMALE" | "MALE"; title: string; bands: { weightBand: string; label: string }[] }[] = [
  {
    gender: "FEMALE",
    title: "Women",
    bands: [
      { weightBand: "-55", label: "-55 kg" },
      { weightBand: "55-65", label: "-65 kg" },
      { weightBand: "+65", label: "+65 kg" },
    ],
  },
  {
    gender: "MALE",
    title: "Men",
    bands: [
      { weightBand: "-55", label: "-55 kg" },
      { weightBand: "55-65", label: "55-65 kg" },
      { weightBand: "65-75", label: "65-75 kg" },
      { weightBand: "75-85", label: "75-85 kg" },
      { weightBand: "+85", label: "+85 kg" },
    ],
  },
];

const LEVEL_LABEL: Record<RankingsLevel, string> = { BEGINNER: "Beginner", INTERMEDIATE: "Intermediate" };

function pad(points: number) {
  return String(points).padStart(2, "0");
}

function DivisionCard({
  title,
  label,
  gender,
  weightBand,
  level,
  initialDivision,
  pageSize,
  search,
}: {
  title: string;
  label: string;
  gender: "MALE" | "FEMALE";
  weightBand: string;
  level: RankingsLevel;
  initialDivision?: DivisionRankingBoardPage;
  pageSize: number;
  search: string;
}) {
  const [entries, setEntries] = useState<RankingsBoardEntry[]>(initialDivision?.entries ?? []);
  const [hasMore, setHasMore] = useState<boolean>(initialDivision?.hasMore ?? false);
  const [page, setPage] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const totalAthletes = initialDivision?.totalAthletes ?? entries.length;
  const ranked = initialDivision?.ranked ?? entries.some((entry) => entry.wins + entry.losses > 0 || entry.points > 0);
  const sfStatus = initialDivision?.superfightDivisionStatus;

  async function handleLoadMore() {
    if (loading || !hasMore) return;
    setLoading(true);
    setError("");
    const nextPage = page + 1;
    try {
      const qs = new URLSearchParams({
        level: level.toLowerCase(),
        gender,
        weightBand,
        page: String(nextPage),
        pageSize: String(pageSize),
      });
      if (search) qs.set("search", search);
      const res = await fetch(`/api/v1/public/rankings?${qs.toString()}`);
      if (!res.ok) throw new Error("Failed to load more rankings.");
      const data = (await res.json()) as { divisions?: DivisionRankingBoardPage[] };
      const match = data.divisions?.[0];
      if (match) {
        setEntries((prev) => [...prev, ...match.entries]);
        setHasMore(match.hasMore);
        setPage(nextPage);
      } else {
        setHasMore(false);
      }
    } catch {
      setError("Could not load more rows. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <article className="flex min-w-0 flex-col border-2 border-black bg-white shadow-[5px_5px_0_0_#000]">
      <header className="flex items-start justify-between gap-3 border-b-2 border-black bg-black px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-red">{title}</p>
          <h3 className="text-display text-2xl font-semibold uppercase leading-none tracking-wide">{label}</h3>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <p className="border border-white/30 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/80">
            {totalAthletes} entered
          </p>
          {sfStatus ? (
            <span
              title={sfStatus.reason}
              className={`px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                sfStatus.eligible ? "bg-brand-red text-white" : "border border-white/25 text-white/60"
              }`}
            >
              {sfStatus.eligible
                ? "SF Active"
                : `E1:${sfStatus.eventCounts.event1} E2:${sfStatus.eventCounts.event2} E3:${sfStatus.eventCounts.event3}`}
            </span>
          ) : null}
        </div>
      </header>

      {entries.length > 0 ? (
        <>
          <ol className="divide-y divide-black/10">
            {entries.map((entry, index) => {
              const displayRank = entry.rank || index + 1;
              const top = ranked && displayRank === 1;
              return (
                <li
                  key={`${entry.slug || entry.displayName}-${displayRank}`}
                  className={`flex items-center gap-3 px-4 py-3 ${top ? "bg-brand-red/10" : ""}`}
                >
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center text-sm font-bold tabular-nums ${
                      ranked
                        ? top
                          ? "bg-brand-red text-white"
                          : "border-2 border-black"
                        : "text-brand-red"
                    }`}
                    aria-label={ranked ? `Rank ${displayRank}` : "Not ranked yet"}
                  >
                    {ranked ? displayRank : <span className="size-2.5 rotate-45 bg-brand-red" aria-hidden="true" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      {entry.slug ? (
                        <Link
                          href={`/grapplers/${entry.slug}`}
                          className="block truncate text-sm font-semibold hover:text-brand-red"
                        >
                          {entry.displayName}
                        </Link>
                      ) : (
                        <p className="truncate text-sm font-semibold">{entry.displayName}</p>
                      )}
                      {entry.superfightEligible ? (
                        <span
                          title={entry.superfightStatusNote || "Superfight qualified"}
                          className="shrink-0 border border-brand-red px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-brand-red"
                        >
                          SF
                        </span>
                      ) : null}
                    </div>
                    {entry.academy ? (
                      <p className="truncate text-[11px] uppercase tracking-wide text-muted-foreground">
                        {entry.academy}
                      </p>
                    ) : null}
                    {entry.carriedPoints && entry.carriedPoints > 0 ? (
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        Includes {entry.carriedPoints} carried promotion pt{entry.carriedPoints === 1 ? "" : "s"}
                      </p>
                    ) : null}
                  </div>
                  <p className="shrink-0 text-display text-xl font-semibold tabular-nums">
                    {pad(entry.points)}
                    <span className="ml-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      pts
                    </span>
                  </p>
                </li>
              );
            })}
          </ol>

          {hasMore ? (
            <div className="mt-auto border-t-2 border-black bg-neutral-50 px-4 py-2.5">
              {error ? <p className="mb-1 text-xs font-medium text-brand-red">{error}</p> : null}
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loading}
                className="w-full border-2 border-black bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition-colors hover:bg-brand-red hover:text-white disabled:opacity-50"
              >
                {loading
                  ? "Loading..."
                  : `Load more (${entries.length} of ${totalAthletes})`}
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <ol className="divide-y divide-black/10" aria-label="Waiting for entries">
          {[0, 1, 2].map((slot) => (
            <li key={slot} className="flex items-center gap-3 px-4 py-3 text-muted-foreground/70">
              <span className="flex size-7 shrink-0 items-center justify-center">
                <span className="size-2.5 rotate-45 bg-black/15" aria-hidden="true" />
              </span>
              <p className="flex-1 text-sm font-medium">
                {search ? "No matching athletes" : "Waiting for entries"}
              </p>
              <p className="text-display text-xl font-semibold tabular-nums">00</p>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

export function RankingsBoard({
  divisions,
  level,
  pageSize = 25,
  initialSearch = "",
}: {
  divisions: DivisionRankingBoardPage[];
  level: RankingsLevel;
  pageSize?: number;
  initialSearch?: string;
}) {
  const byKey = new Map(divisions.map((d) => [`${d.gender}|${d.weightBand}`, d]));
  const anyRanked = divisions.some((d) => d.ranked);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Division level" className="flex gap-2">
          {(Object.keys(LEVEL_LABEL) as RankingsLevel[]).map((key) => {
            const active = key === level;
            const href = initialSearch
              ? `/rankings?level=${key.toLowerCase()}&search=${encodeURIComponent(initialSearch)}`
              : `/rankings?level=${key.toLowerCase()}`;
            return (
              <Link
                key={key}
                href={href}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={`border-2 border-black px-4 py-2 text-xs font-semibold uppercase tracking-wider shadow-[3px_3px_0_0_#000] transition-colors ${
                  active ? "bg-brand-red text-white" : "bg-white hover:bg-brand-red/10"
                }`}
              >
                {LEVEL_LABEL[key]}
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-3">
          <form action="/rankings" method="get" className="flex items-center gap-1.5">
            <input type="hidden" name="level" value={level.toLowerCase()} />
            <input
              type="search"
              name="search"
              defaultValue={initialSearch}
              placeholder="Search grappler or gym..."
              aria-label="Search grappler or gym"
              className="w-48 border-2 border-black bg-white px-2.5 py-1.5 text-xs font-medium placeholder:text-muted-foreground focus:outline-none sm:w-56"
            />
            <button
              type="submit"
              className="border-2 border-black bg-black px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-brand-red"
            >
              Find
            </button>
            {initialSearch ? (
              <Link
                href={`/rankings?level=${level.toLowerCase()}`}
                className="border-2 border-black bg-white px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider"
              >
                Clear
              </Link>
            ) : null}
          </form>

          <p className="bg-white/80 px-2 py-1 text-xs uppercase tracking-[0.14em] text-muted-foreground">
            {anyRanked ? "Ranked by points" : "Ranks start when matches are decided"}
          </p>
        </div>
      </div>

      <div className="mt-8 space-y-10">
        {GROUPS.map((group) => (
          <section key={group.gender} aria-label={`${group.title} divisions`}>
            <h2 className="text-display mb-4 text-3xl font-semibold uppercase tracking-wide">
              {group.title}{" "}
              <span className="ml-3 text-base text-brand-red">{LEVEL_LABEL[level]}</span>
            </h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {group.bands.map((band) => {
                const initialDivision = byKey.get(`${group.gender}|${band.weightBand}`);
                return (
                  <DivisionCard
                    key={`${level}-${group.gender}-${band.weightBand}-${initialSearch}`}
                    title={`${group.title} · ${LEVEL_LABEL[level]}`}
                    label={band.label}
                    gender={group.gender}
                    weightBand={band.weightBand}
                    level={level}
                    initialDivision={initialDivision}
                    pageSize={pageSize}
                    search={initialSearch}
                  />
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
