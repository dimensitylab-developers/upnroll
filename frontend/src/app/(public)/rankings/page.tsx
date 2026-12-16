import { connection } from "next/server";
import { cachedRankingBoardPage } from "@/lib/public-reads";
import { HowRankingsWork } from "@/features/rankings/how-rankings-work";
import { KnowYourPoints } from "@/features/rankings/know-your-points";
import { RankingsBoard, type RankingsLevel } from "@/features/rankings/rankings-board";
import { SectionBanner } from "@/components/home/section-banner";

/** Request-bound via searchParams. Do not instant-prerender. */
export const instant = false;

export default async function PublicRankingsPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; search?: string }>;
}) {
  await connection();
  const { level: levelParam, search: searchParam } = await searchParams;
  const level: RankingsLevel = levelParam?.toLowerCase() === "intermediate" ? "INTERMEDIATE" : "BEGINNER";
  const search = (searchParam ?? "").trim().slice(0, 80);

  // Server-side paginated rankings (default 25 per division) so large rosters
  // never dump all 1,200+ grapplers into a single HTML/JSON payload.
  const pageData = await cachedRankingBoardPage({
    level,
    page: 1,
    pageSize: 25,
    search: search || undefined,
  });

  return (
    <main className="route-enter min-h-screen bg-background halftone-bg">
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:space-y-10 sm:px-6 sm:py-14 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <SectionBanner>On the board</SectionBanner>
            <h1 className="text-display text-4xl font-semibold uppercase tracking-wide sm:text-5xl">
              Rankings
            </h1>
          </div>
          <HowRankingsWork />
        </div>

        <KnowYourPoints />

        <RankingsBoard
          divisions={pageData.divisions}
          level={level}
          pageSize={pageData.pageSize}
          initialSearch={search}
        />
      </div>
    </main>
  );
}
