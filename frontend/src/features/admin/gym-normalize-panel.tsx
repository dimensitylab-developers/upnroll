"use client";

import { useActionState, useMemo, useState } from "react";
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
export function GymNormalizePanel({ eventId, rows }: { eventId: string; rows: EventGymRowView[] }) {
  const [filter, setFilter] = useState("");
  const unique = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const key = row.academy.trim();
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([academy, count]) => ({ academy, count }))
      .sort((a, b) => b.count - a.count || a.academy.localeCompare(b.academy));
  }, [rows]);

  const filteredRows = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) =>
      [row.displayName, row.academy, row.divisionName].join(" ").toLowerCase().includes(needle)
    );
  }, [filter, rows]);

  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">No confirmed registrations on this event yet.</p>;
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h2 className="text-display text-xl font-semibold uppercase tracking-wide">Merge gym names</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Same gym typed differently (for example FLOWING TIGERS vs FLOWING TIGER MMA) breaks teammate pairing.
            Rename the odd spellings to one canonical name for everyone on this event.
          </p>
        </div>
        <ul className="space-y-3">
          {unique.map((entry) => (
            <AcademyRenameRow
              key={entry.academy}
              eventId={eventId}
              academy={entry.academy}
              count={entry.count}
            />
          ))}
          {unique.length === 0 ? (
            <p className="text-sm text-muted-foreground">Every confirmed grappler still has a blank academy.</p>
          ) : null}
        </ul>
      </section>

      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-display text-xl font-semibold uppercase tracking-wide">Per grappler</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Edit one athlete at a time when only a single name needs fixing.
            </p>
          </div>
          <Input
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filter by name or gym"
            className="max-w-xs border-2 border-black"
          />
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
              {filteredRows.map((row) => (
                <GrapplerAcademyRow key={row.registrationId} eventId={eventId} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
