import Link from "next/link";
import { connection } from "next/server";
import {
  cachedPublicDivisions,
  cachedPublicEvents,
  cachedPublicSchedule,
  cachedPublishedBracketOrNull,
} from "@/lib/public-reads";
import { BracketView } from "@/features/brackets/bracket-view";
import { LiveRefresh } from "@/components/home/live-refresh";
import { PreEventBoard } from "@/features/brackets/pre-event-board";
import { SectionBanner } from "@/components/home/section-banner";
import { Badge } from "@/components/ui/badge";

/** Request-bound via searchParams (division filter). Do not instant-prerender. */
export const instant = false;

export default async function LiveBracketsPage({
  searchParams,
}: {
  searchParams: Promise<{ division?: string }>;
}) {
  await connection();
  const { division: selectedDivisionParam } = await searchParams;

  // Cached public reads with minute freshness; LiveRefresh soft-revalidates the tree.
  const events = await cachedPublicEvents();
  const focus =
    events.find((event) => event.status === "REGISTRATION_OPEN" || event.status === "REGISTRATION_CLOSED") ??
    events.find((event) => event.status === "COMPLETED") ??
    events[0] ??
    null;

  const [divisions, schedule] = focus
    ? await Promise.all([cachedPublicDivisions(focus._id), cachedPublicSchedule(focus.slug).catch(() => [])])
    : [[], []];

  // Discover which divisions have a published bracket without serializing every bracket's
  // full match tree into the HTML payload (cuts 2.57 MB multi-division payload by >90%).
  const publishedMeta = focus
    ? (
        await Promise.all(
          divisions.map(async (division) => {
            const result = await cachedPublishedBracketOrNull(division._id);
            return result ? { division, result } : null;
          })
        )
      ).filter((row): row is NonNullable<typeof row> => row !== null)
    : [];

  const activeRow =
    publishedMeta.find((row) => row.division._id === selectedDivisionParam) ?? publishedMeta[0] ?? null;

  const liveNow = schedule.filter((match) => match.status === "LIVE");
  const scheduled = schedule.filter((match) => match.status === "SCHEDULED");
  const calledToMat = [
    ...liveNow,
    ...scheduled.filter((match) => Boolean(match.scheduledAt)),
    ...scheduled.filter((match) => !match.scheduledAt),
  ];
  const decided = schedule.filter((match) => match.status === "COMPLETED");
  const waiting = schedule.filter((match) => match.status === "PENDING");

  const preEvent =
    Boolean(focus) &&
    liveNow.length === 0 &&
    scheduled.length === 0 &&
    decided.length === 0 &&
    publishedMeta.length === 0;

  return (
    <main className="route-enter relative min-h-screen overflow-hidden px-4 py-16">
      <div className="relative mx-auto max-w-5xl">
        {!preEvent && (
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <LiveRefresh seconds={15} />
          </div>
        )}
        {!preEvent && <h1 className="text-display text-4xl font-semibold">Brackets</h1>}

        {!focus && (
          <p className="copy-slab mt-10 text-sm text-muted-foreground">
            No public event is up yet. Check back when an event opens.
          </p>
        )}

        {focus && preEvent && (
          <PreEventBoard
            eventName={focus.name}
            eventDate={new Date(focus.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
            eventHref={`/events/${focus.slug}`}
          />
        )}

        {focus && !preEvent && (
          <>
            <section className="mt-10 border-2 border-black bg-white p-5 shadow-[6px_6px_0_0_#000]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-red">On the board</p>
              <h2 className="text-display mt-1 text-2xl font-semibold">{focus.name}</h2>
              <p className="mt-1 text-sm">
                {new Date(focus.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
                {" · "}
                <Link href={`/events/${focus.slug}`} className="underline">
                  Event page
                </Link>
              </p>
              <div className="mt-4 flex flex-wrap gap-2 text-sm">
                <Badge variant="outline">Live now {liveNow.length}</Badge>
                <Badge variant="outline">Ready / scheduled {scheduled.length}</Badge>
                <Badge variant="outline">Waiting {waiting.length}</Badge>
                <Badge variant="outline">Decided {decided.length}</Badge>
                <Badge variant="outline">Published divisions {publishedMeta.length}</Badge>
              </div>
            </section>

            {calledToMat.length > 0 && (
              <section className="mt-12">
                <SectionBanner>Called to the mat</SectionBanner>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {calledToMat.slice(0, 24).map((match) => (
                    <li key={`${match._id ?? `${match.round}-${match.order}-${match.competitorAName}-${match.competitorBName}`}`} className="border-2 border-black bg-white p-4 shadow-[4px_4px_0_0_#000]">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-red">
                        {match.status === "LIVE" ? "LIVE · " : ""}Mat {match.mat || "TBD"} · Round {match.round + 1}
                      </p>
                      <p className="mt-2 font-semibold">
                        {match.competitorAName ?? "TBD"} <span className="text-muted-foreground">vs</span> {match.competitorBName ?? "TBD"}
                      </p>
                      {match.scheduledAt && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {new Date(match.scheduledAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {decided.length > 0 && (
              <section className="mt-12">
                <SectionBanner>Just decided</SectionBanner>
                <ul className="space-y-2">
                  {[...decided].reverse().slice(0, 12).map((match) => (
                    <li key={`${match.round}-${match.order}-${match.winnerName}`} className="flex flex-wrap items-center justify-between gap-2 border-2 border-black bg-white px-4 py-3 text-sm shadow-[3px_3px_0_0_#000]">
                      <span>
                        {match.competitorAName ?? "TBD"} vs {match.competitorBName ?? "TBD"}
                      </span>
                      <span className="font-semibold">
                        {match.winnerName ? `🏆 ${match.winnerName}` : "Bye"}
                        {match.resultMethod ? ` · ${match.resultMethod}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {publishedMeta.length > 0 && activeRow && (
              <section className="mt-12">
                <SectionBanner>Published brackets</SectionBanner>
                {publishedMeta.length > 1 ? (
                  <nav aria-label="Select division bracket" className="mb-6 flex flex-wrap gap-2">
                    {publishedMeta.map((row) => {
                      const active = row.division._id === activeRow.division._id;
                      return (
                        <Link
                          key={row.division._id}
                          href={`/brackets?division=${row.division._id}`}
                          scroll={false}
                          aria-current={active ? "page" : undefined}
                          className={`border-2 border-black px-3 py-1.5 text-xs font-semibold uppercase tracking-wider shadow-[2px_2px_0_0_#000] transition-colors ${
                            active ? "bg-brand-red text-white" : "bg-white hover:bg-brand-red/10"
                          }`}
                        >
                          {row.division.name}
                        </Link>
                      );
                    })}
                  </nav>
                ) : null}

                <div>
                  <h3 className="mb-4 text-display text-xl font-semibold">{activeRow.division.name}</h3>
                  <BracketView
                    matches={activeRow.result.matches}
                    roundsCount={activeRow.result.bracket.roundsCount}
                    format={activeRow.result.bracket.format}
                  />
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
