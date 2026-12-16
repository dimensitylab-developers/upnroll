import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/session";
import { NotFoundError } from "@/server/http/errors";
import { getEventForAdmin } from "@/server/services/eventService";
import { listEventGymRoster } from "@/server/services/gymNormalizeService";
import { GymNormalizePanel } from "@/features/admin/gym-normalize-panel";
import { PageBackLink } from "@/components/layout/page-back-link";
import Link from "next/link";

/** Session/DB-bound route — allow blocking navigation under Cache Components. */
export const instant = false;

const PAGE_SIZE = 25;

export default async function AdminEventGymsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const [{ id }, { page: pageParam, q = "" }] = await Promise.all([params, searchParams]);
  const actor = await requireActor("ADMIN");
  let event;
  try {
    event = await getEventForAdmin(actor, id);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }
  const allRows = await listEventGymRoster(actor, id);

  // Aggregate unique gyms across the full event roster on the server (~20-40 rows, tiny payload).
  const counts = new Map<string, number>();
  for (const row of allRows) {
    const key = row.academy.trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const uniqueAcademies = [...counts.entries()]
    .map(([academy, count]) => ({ academy, count }))
    .sort((a, b) => b.count - a.count || a.academy.localeCompare(b.academy));

  const needle = q.trim().toLowerCase();
  const filtered = needle
    ? allRows.filter((row) =>
        [row.displayName, row.academy, row.divisionName].join(" ").toLowerCase().includes(needle)
      )
    : allRows;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(totalPages, Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1));
  const startIdx = (page - 1) * PAGE_SIZE;
  const pageRows = filtered.slice(startIdx, startIdx + PAGE_SIZE).map((r) => ({
    userId: r.userId,
    registrationId: r.registrationId,
    displayName: r.displayName,
    academy: r.academy,
    divisionId: r.divisionId,
    divisionName: r.divisionName,
  }));

  const pageHref = (targetPage: number) => {
    const qs = new URLSearchParams();
    if (needle) qs.set("q", q.trim());
    if (targetPage > 1) qs.set("page", String(targetPage));
    const query = qs.toString();
    return `/admin/events/${id}/gyms${query ? `?${query}` : ""}#per-grappler`;
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-0 sm:px-6">
      <PageBackLink href={`/admin/events/${id}`} label="Back to event" />

      <section className="border-2 border-black bg-black px-5 py-7 text-white shadow-[8px_8px_0_0_#c8102e] sm:px-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-red">After registration closes</p>
        <h1 className="text-display mt-2 text-3xl font-semibold">Gym names</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/70">
          Align academy spellings for{" "}
          <Link href={`/admin/events/${id}`} className="underline">
            {event.name}
          </Link>{" "}
          so brackets can treat teammates as the same gym.
        </p>
      </section>

      <GymNormalizePanel
        eventId={id}
        uniqueAcademies={uniqueAcademies}
        rows={pageRows}
        totalRows={allRows.length}
        filteredTotal={filtered.length}
        page={page}
        totalPages={totalPages}
        pageSize={PAGE_SIZE}
        initialSearch={q}
        prevHref={page > 1 ? pageHref(page - 1) : null}
        nextHref={page < totalPages ? pageHref(page + 1) : null}
      />
    </div>
  );
}
