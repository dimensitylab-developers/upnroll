import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireActor } from "@/server/auth/session";
import { listFightersForAdmin } from "@/server/services/fighterService";
import { FightersSearch } from "@/features/admin/fighters-search";
import { AdminEmpty } from "@/features/admin/ui/admin-empty";

/** Session/DB-bound route — allow blocking navigation under Cache Components. */
export const instant = false;

export const metadata: Metadata = { title: "Grapplers" };

const PAGE_SIZE = 25;

export default async function AdminFightersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const { q = "", page: pageParam } = await searchParams;
  const fighters = await listFightersForAdmin(await requireActor("ADMIN"));
  const needle = q.trim().toLowerCase();
  const filtered = needle
    ? fighters.filter((fighter) => {
        const hay = [fighter.displayName, fighter.email, fighter.academy, fighter.cityState, fighter.userId]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(needle);
      })
    : fighters;

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(totalPages, Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1));
  const startIdx = (page - 1) * PAGE_SIZE;
  const pageFighters = filtered.slice(startIdx, startIdx + PAGE_SIZE);

  const pageHref = (targetPage: number) => {
    const qs = new URLSearchParams();
    if (needle) qs.set("q", q.trim());
    if (targetPage > 1) qs.set("page", String(targetPage));
    const query = qs.toString();
    return `/admin/grapplers${query ? `?${query}` : ""}`;
  };

  const exportHref = needle
    ? `/api/v1/admin/grapplers/export?q=${encodeURIComponent(q.trim())}`
    : "/api/v1/admin/grapplers/export";

  return (
    <div className="space-y-8">
      <section className="border-2 border-black bg-black px-5 py-7 text-white shadow-[8px_8px_0_0_#c8102e] sm:px-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-red">Roster</p>
        <h1 className="text-display mt-2 text-3xl font-semibold">Grapplers</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/70">
          Open a name to read the full registration sheet — personal, competition, medical, and terms.
        </p>
        <p className="mt-4 text-display text-4xl font-semibold text-brand-red">{fighters.length}</p>
        <p className="text-xs uppercase tracking-[0.18em] text-white/50">on the books</p>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Suspense fallback={null}>
          <FightersSearch defaultValue={q} />
        </Suspense>
        <a
          href={exportHref}
          download
          className="border-2 border-black bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider shadow-[3px_3px_0_0_#000] hover:bg-brand-red hover:text-white"
        >
          Export full roster (CSV)
        </a>
      </div>

      <p className="text-xs text-muted-foreground">
        Showing {pageFighters.length > 0 ? `${startIdx + 1}–${startIdx + pageFighters.length}` : "0"} of{" "}
        {filtered.length} grappler{filtered.length === 1 ? "" : "s"} (Page {page} of {totalPages}).
      </p>

      <div className="space-y-3">
        {pageFighters.map((fighter) => {
          const name = fighter.displayName.trim() || "Unnamed grappler";
          const meta = [fighter.academy, fighter.cityState, fighter.weightDivision].filter((part) => part.trim()).join(" · ");
          return (
            <Link
              key={fighter.userId}
              href={`/admin/grapplers/${fighter.userId}`}
              className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 border-2 border-black bg-white p-3 shadow-[4px_4px_0_0_#000] transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0_0_#c8102e] sm:gap-4 sm:p-4"
            >
              <div className="aspect-[3/4] w-full overflow-hidden border-2 border-black bg-[#efeae2] flex items-center justify-center">
                {fighter.hasPhoto ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/v1/admin/grapplers/${fighter.userId}/photo`}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="px-1 text-center text-[9px] uppercase tracking-wider text-muted-foreground">No photo</span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Full name (as per ID)</p>
                <p className="text-display truncate text-xl font-semibold sm:text-2xl">{name}</p>
                <p className="mt-1 truncate text-sm text-muted-foreground">{fighter.email || "No email"}</p>
                {meta ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{meta}</p> : null}
              </div>
              <span className="hidden text-xs font-semibold uppercase tracking-wider text-brand-red sm:inline">Open sheet →</span>
            </Link>
          );
        })}
        {pageFighters.length === 0 && <AdminEmpty>No grapplers match that search.</AdminEmpty>}
      </div>

      {totalPages > 1 ? (
        <nav aria-label="Grapplers pagination" className="flex items-center justify-between text-xs">
          {page > 1 ? (
            <Link
              href={pageHref(page - 1)}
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
              href={pageHref(page + 1)}
              className="border-2 border-black bg-white px-3 py-1.5 font-semibold uppercase tracking-wider"
            >
              Next {PAGE_SIZE} →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
