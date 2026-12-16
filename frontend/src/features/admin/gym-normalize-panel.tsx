"use client";

import { useActionState } from "react";
import Link from "next/link";
import {
  renameEventAcademyAction,
  setGrapplerAcademyAction,
  type GymNormalizeState,
} from "./gym-normalize-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type EventGymRowView = {
  userId: string;
  registrationId: string;
  displayName: string;
  academy: string;
  divisionId: string;
  divisionName: string;
};

const initial: GymNormalizeState = {};

function AcademyRenameRow({
  eventId,
  academy,
  count,
}: {
  eventId: string;
  academy: string;
  count: number;
}) {
  const [state, action, pending] = useActionState(renameEventAcademyAction, initial);
  return (
    <li className="border-2 border-black bg-white p-3 shadow-[3px_3px_0_0_#000]">
      <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <input type="hidden" name="eventId" value={eventId} />
        <input type="hidden" name="fromAcademy" value={academy} />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Current · {count} grappler{count === 1 ? "" : "s"}
          </p>
          <p className="text-display truncate text-lg font-semibold uppercase tracking-wide">{academy || "(blank)"}</p>
        </div>
        <div className="min-w-0 flex-1">
          <label className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Rename to
          </label>
          <Input
            name="toAcademy"
            defaultValue={academy}
            required
            className="mt-1 border-2 border-black"
            placeholder="Canonical gym name"
          />
        </div>
        <Button type="submit" disabled={pending || !academy} loading={pending} className="shrink-0">
          {pending ? "Saving…" : "Apply to all"}
        </Button>
      </form>
      {state.message ? <p className="mt-2 text-xs text-brand-red">{state.message}</p> : null}
      {state.error ? <p className="mt-2 text-xs text-primary">{state.error}</p> : null}
    </li>
  );
}

function GrapplerAcademyRow({ eventId, row }: { eventId: string; row: EventGymRowView }) {
  const [state, action, pending] = useActionState(setGrapplerAcademyAction, initial);
  return (
    <tr className="border-t border-black/10 align-top">
      <td className="px-3 py-3">
        <p className="font-semibold">{row.displayName}</p>
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{row.divisionName}</p>
      </td>
      <td className="px-3 py-3">
        <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input type="hidden" name="eventId" value={eventId} />
          <input type="hidden" name="userId" value={row.userId} />
          <Input
            name="academy"
            defaultValue={row.academy}
            required
            className="border-2 border-black"
            aria-label={`Academy for ${row.displayName}`}
          />
          <Button type="submit" size="sm" disabled={pending} loading={pending} className="shrink-0">
            {pending ? "…" : "Save"}
          </Button>
        </form>
        {state.message ? <p className="mt-1 text-xs text-brand-red">{state.message}</p> : null}
        {state.error ? <p className="mt-1 text-xs text-primary">{state.error}</p> : null}
      </td>
    </tr>
  );
}

/** After registration closes: merge / edit gym names so brackets treat teammates as the same gym. */
export function GymNormalizePanel({
  eventId,
  uniqueAcademies,
  rows,
  totalRows,
  filteredTotal,
  page,
  totalPages,
  pageSize,
  initialSearch,
  prevHref,
  nextHref,
}: {
  eventId: string;
  uniqueAcademies: { academy: string; count: number }[];
  rows: EventGymRowView[];
  totalRows: number;
  filteredTotal: number;
  page: number;
  totalPages: number;
  pageSize: number;
  initialSearch: string;
  prevHref: string | null;
  nextHref: string | null;
}) {
  if (totalRows === 0) {
    return <p className="text-sm text-muted-foreground">No confirmed registrations on this event yet.</p>;
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h2 className="text-display text-xl font-semibold uppercase tracking-wide">
            Merge gym names ({uniqueAcademies.length})
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Same gym typed differently (for example FLOWING TIGERS vs FLOWING TIGER MMA) breaks teammate pairing.
            Rename the odd spellings to one canonical name for everyone on this event.
          </p>
        </div>
        <ul className="space-y-3">
          {uniqueAcademies.map((entry) => (
            <AcademyRenameRow
              key={entry.academy}
              eventId={eventId}
              academy={entry.academy}
              count={entry.count}
            />
          ))}
          {uniqueAcademies.length === 0 ? (
            <p className="text-sm text-muted-foreground">Every confirmed grappler still has a blank academy.</p>
          ) : null}
        </ul>
      </section>

      <section id="per-grappler" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-display text-xl font-semibold uppercase tracking-wide">
              Per grappler ({filteredTotal})
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Edit one athlete at a time (Page {page} of {totalPages}).
            </p>
          </div>
          <form action={`/admin/events/${eventId}/gyms#per-grappler`} method="get" className="flex items-center gap-1.5">
            <Input
              name="q"
              defaultValue={initialSearch}
              placeholder="Filter by name or gym"
              className="max-w-xs border-2 border-black"
            />
            <Button type="submit" size="sm">
              Find
            </Button>
            {initialSearch ? (
              <Link
                href={`/admin/events/${eventId}/gyms#per-grappler`}
                className="border-2 border-black bg-white px-2.5 py-2 text-xs font-semibold uppercase tracking-wider"
              >
                Clear
              </Link>
            ) : null}
          </form>
        </div>
        <div className="overflow-x-auto border-2 border-black bg-white shadow-[4px_4px_0_0_#000]">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-black text-white">
              <tr>
                <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.16em]">Grappler</th>
                <th className="px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.16em]">Academy / gym</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <GrapplerAcademyRow key={row.registrationId} eventId={eventId} row={row} />
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-3 py-6 text-center text-sm text-muted-foreground">
                    No matching grapplers on this page.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {totalPages > 1 ? (
          <nav aria-label="Gym roster pagination" className="flex items-center justify-between text-xs">
            {prevHref ? (
              <Link
                href={prevHref}
                className="border-2 border-black bg-white px-3 py-1.5 font-semibold uppercase tracking-wider"
              >
                ← Previous {pageSize}
              </Link>
            ) : (
              <span />
            )}
            <span className="text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            {nextHref ? (
              <Link
                href={nextHref}
                className="border-2 border-black bg-white px-3 py-1.5 font-semibold uppercase tracking-wider"
              >
                Next {pageSize} →
              </Link>
            ) : (
              <span />
            )}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
