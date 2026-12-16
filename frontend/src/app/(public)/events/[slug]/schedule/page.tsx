import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { cachedEventAnnouncementBoard, cachedPublicEvent, cachedPublicSchedule } from "@/lib/public-reads";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { NotFoundError } from "@/server/http/errors";
import { PageBackLink } from "@/components/layout/page-back-link";
import { ScrollRegion } from "@/components/layout/scroll-region";
import { MatchAnnouncementBanner } from "@/components/events/match-announcement-banner";

/** Request-bound via searchParams pagination. Do not instant-prerender. */
export const instant = false;

const PAGE_SIZE = 40;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  try {
    const event = await cachedPublicEvent(slug);
    return { title: `${event.name} schedule` };
  } catch {
    return { title: "Schedule" };
  }
}

function formatScheduledAt(value: unknown, timeZone: string): string {
  if (!value) return "TBA";
  const date = new Date(value as string | Date);
  if (Number.isNaN(date.getTime())) return "TBA";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

async function ScheduleContent({
  slug,
  searchParams,
}: {
  slug: string;
  searchParams: Promise<{ page?: string }>;
}) {
  const { page: pageParam } = await searchParams;
  let matches;
  let board;
  try {
    [matches, board] = await Promise.all([
      cachedPublicSchedule(slug),
      cachedEventAnnouncementBoard(slug),
    ]);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }

  const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(totalPages, Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1));
  const startIdx = (page - 1) * PAGE_SIZE;
  const pageMatches = matches.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <>
      <MatchAnnouncementBanner mats={board.mats} eventName={board.eventName} />
      {matches.length > 0 ? (
        <p className="mb-3 text-xs text-muted-foreground">
          Showing matches {startIdx + 1}–{startIdx + pageMatches.length} of {matches.length} (Page {page} of {totalPages}).
        </p>
      ) : null}
      <ScrollRegion label="Swipe for full schedule">
        <Table className="min-w-[36rem]">
          <TableHeader>
            <TableRow>
              <TableHead>Matchup</TableHead>
              <TableHead>Mat</TableHead>
              <TableHead>Time</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pageMatches.map((m) => (
              <TableRow key={String(m._id)}>
                <TableCell>{m.competitorAName ?? "TBD"} vs {m.competitorBName ?? "TBD"}</TableCell>
                <TableCell>{m.mat || ""}</TableCell>
                <TableCell>{formatScheduledAt(m.scheduledAt, board.timezone)}</TableCell>
                <TableCell>
                  <Badge variant="outline">{m.status}</Badge>
                </TableCell>
              </TableRow>
            ))}
            {pageMatches.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-sm text-muted-foreground">
                  No published matches yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </ScrollRegion>
      {totalPages > 1 ? (
        <nav aria-label="Schedule pagination" className="mt-4 flex items-center justify-between text-xs">
          {page > 1 ? (
            <Link
              href={`/events/${slug}/schedule?page=${page - 1}`}
              className="border-2 border-black bg-white px-3 py-1.5 font-semibold uppercase tracking-wider"
            >
              ← Previous {PAGE_SIZE}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link
              href={`/events/${slug}/schedule?page=${page + 1}`}
              className="border-2 border-black bg-white px-3 py-1.5 font-semibold uppercase tracking-wider"
            >
              Next {PAGE_SIZE} →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </>
  );
}

export default async function PublicSchedulePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;

  return (
    <main className="min-h-screen bg-background halftone-bg px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <PageBackLink href={`/events/${slug}`} label="Back to event" />
        <h1 className="text-display copy-slab mb-6 text-3xl font-semibold sm:mb-8 sm:text-4xl">Schedule</h1>
        <Suspense fallback={<p className="copy-slab text-sm text-muted-foreground">Loading schedule…</p>}>
          <ScheduleContent slug={slug} searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
