"use client";

import { useActionState } from "react";
import { mergeDivisionsAction, type EventActionState } from "./actions";
import { Button } from "@/components/ui/button";

type DivisionOption = {
  id: string;
  name: string;
  merged?: boolean;
};

const initialState: EventActionState = {};

export function DivisionMergeForm({
  eventId,
  divisions,
}: {
  eventId: string;
  divisions: DivisionOption[];
}) {
  const [state, formAction, pending] = useActionState(mergeDivisionsAction, initialState);
  const active = divisions.filter((d) => !d.merged);

  if (active.length < 2) return null;

  return (
    <form action={formAction} className="manga-panel space-y-4 p-5 sm:p-6">
      <div>
        <h2 className="text-display text-lg font-semibold">Organiser-Approved Division Merge (&lt; 4 athletes)</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Divisions with fewer than 4 athletes are never merged automatically. Select the source division, destination
          division, and record the agreed rule adjustments for fairness.
        </p>
      </div>

      {state.error ? <p className="text-sm text-primary">{state.error}</p> : null}
      {state.ok ? <p className="text-sm text-emerald-700">{state.ok}</p> : null}

      <input type="hidden" name="eventId" value={eventId} />

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Source division (to merge out)</span>
          <select
            name="sourceDivisionId"
            required
            className="w-full border-2 border-black bg-white px-2.5 py-2 text-xs font-medium normal-case"
          >
            <option value="">Choose source…</option>
            {active.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Target division (receiving athletes)</span>
          <select
            name="targetDivisionId"
            required
            className="w-full border-2 border-black bg-white px-2.5 py-2 text-xs font-medium normal-case"
          >
            <option value="">Choose target…</option>
            {active.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block space-y-1 text-xs font-semibold uppercase tracking-wider">
        <span>Agreed rule adjustments / fairness notes (required)</span>
        <textarea
          name="mergeRuleNotes"
          required
          rows={2}
          placeholder="e.g. Merged Men -55 kg (2 athletes) into Men 55-65 kg Beginner; 5-minute bouts, standard No-Gi points."
          className="w-full border-2 border-black bg-white px-3 py-2 text-xs font-normal normal-case"
        />
      </label>

      <Button type="submit" variant="outline" disabled={pending} loading={pending}>
        {pending ? "Merging…" : "Approve & merge division"}
      </Button>
    </form>
  );
}
