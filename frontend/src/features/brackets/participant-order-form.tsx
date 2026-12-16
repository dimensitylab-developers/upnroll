"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { generateBracketAction, type BracketActionState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowUp, ArrowDown } from "lucide-react";

type Participant = {
  registrationId: string;
  displayName: string;
  academy?: string;
  beltRank?: string;
  yearsTraining?: number;
  careerWins?: number;
};

const initialState: BracketActionState = {};

export function ParticipantOrderForm({
  eventId,
  divisionId,
  participants,
  defaultFormat = "SINGLE_ELIMINATION",
  defaultByePolicy = "TOP_SEED",
}: {
  eventId: string;
  divisionId: string;
  participants: Participant[];
  defaultFormat?: "SINGLE_ELIMINATION" | "ROUND_ROBIN";
  defaultByePolicy?: "TOP_SEED" | "ORGANISER_REVIEW" | "BALANCED_SPREAD";
}) {
  const [order, setOrder] = useState(participants);
  const [format, setFormat] = useState<"SINGLE_ELIMINATION" | "ROUND_ROBIN">(defaultFormat);
  const [byePolicy, setByePolicy] = useState<"TOP_SEED" | "ORGANISER_REVIEW" | "BALANCED_SPREAD">(defaultByePolicy);
  const [state, formAction, pending] = useActionState(generateBracketAction, initialState);

  // Default the seed field imperatively after mount, not during render —
  // Date.now() is impure and must not run in the render body.
  const seedInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (seedInputRef.current && !seedInputRef.current.value) {
      seedInputRef.current.value = String(Date.now() % 100000);
    }
  }, []);

  function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
  }

  if (participants.length === 0) {
    return <p className="text-sm text-muted-foreground">No confirmed registrations in this division yet.</p>;
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="divisionId" value={divisionId} />
      <input type="hidden" name="orderedRegistrationIds" value={order.map((p) => p.registrationId).join(",")} />

      {state.error && <p className="text-sm text-primary">{state.error}</p>}
      {state.ok && <p className="text-sm text-emerald-700">{state.ok}</p>}

      <div className="flex flex-wrap items-center gap-4 border-2 border-black/15 bg-neutral-50 p-3 text-xs">
        <label className="flex items-center gap-2 font-semibold uppercase tracking-wider">
          <span>Format</span>
          <select
            name="format"
            value={format}
            onChange={(e) => setFormat(e.target.value as "SINGLE_ELIMINATION" | "ROUND_ROBIN")}
            className="border-2 border-black bg-white px-2 py-1 text-xs font-medium normal-case"
          >
            <option value="SINGLE_ELIMINATION">Single Elimination</option>
            <option value="ROUND_ROBIN">Round Robin (Berger)</option>
          </select>
        </label>

        {format === "SINGLE_ELIMINATION" ? (
          <label className="flex items-center gap-2 font-semibold uppercase tracking-wider">
            <span>BYE Policy</span>
            <select
              name="byePolicy"
              value={byePolicy}
              onChange={(e) =>
                setByePolicy(e.target.value as "TOP_SEED" | "ORGANISER_REVIEW" | "BALANCED_SPREAD")
              }
              className="border-2 border-black bg-white px-2 py-1 text-xs font-medium normal-case"
            >
              <option value="TOP_SEED">Top seeds (standard)</option>
              <option value="ORGANISER_REVIEW">Organiser review required</option>
              <option value="BALANCED_SPREAD">Balanced spread</option>
            </select>
          </label>
        ) : (
          <input type="hidden" name="byePolicy" value="BALANCED_SPREAD" />
        )}
      </div>

      <ol className="space-y-1.5">
        {order.map((p, i) => (
          <li key={p.registrationId} className="flex items-center justify-between manga-panel px-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="mr-2 text-muted-foreground">Seed {i + 1}</span>
              {p.displayName}
              {p.academy || p.beltRank ? (
                <span className="mt-0.5 block truncate text-[11px] uppercase tracking-wide text-muted-foreground">
                  {[p.academy, p.beltRank, p.yearsTraining ? `${p.yearsTraining}y` : ""].filter(Boolean).join(" · ")}
                </span>
              ) : null}
            </span>
            <span className="flex gap-1">
              <Button type="button" size="icon" variant="ghost" className="size-6" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp className="size-3.5" />
              </Button>
              <Button type="button" size="icon" variant="ghost" className="size-6" disabled={i === order.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown className="size-3.5" />
              </Button>
            </span>
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" name="mode" value="fair" disabled={pending} loading={pending}>
          {pending ? "Generating…" : "Generate fair bracket (6-factor + gym split)"}
        </Button>
        <Button type="submit" name="mode" value="manual" variant="outline" disabled={pending} loading={pending}>
          Use manual order
        </Button>
        <span className="text-sm text-muted-foreground">or</span>
        <Input
          ref={seedInputRef}
          name="seed"
          defaultValue=""
          placeholder="seed"
          className="w-24"
          aria-label="Random seed"
        />
        <Button type="submit" name="mode" value="random" variant="outline" disabled={pending} loading={pending}>
          Randomize
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Fair bracket orders athletes using age, weight, belt, training years, match record &amp; gym separation. Regenerating replaces the draft bracket (locked once published).
      </p>
    </form>
  );
}
