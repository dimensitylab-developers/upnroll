"use client";

import { useActionState } from "react";
import { recordAthletePromotionAction, type RankingActionState } from "@/features/rankings/actions";
import {
  MEN_WEIGHT_BAND_OPTIONS,
  WOMEN_WEIGHT_BAND_OPTIONS,
  weightBandOptionsForGender,
} from "@/features/fighters/weight-bands";
import { Button } from "@/components/ui/button";

const initialState: RankingActionState = {};

export function BeltPromotionCard({
  userId,
  gender,
  currentBelt,
  lockedWeightBand,
  promotionHistory,
  weightClassHistory,
}: {
  userId: string;
  gender?: string;
  currentBelt: string;
  lockedWeightBand?: string;
  promotionHistory?: {
    fromBelt: string;
    toBelt: string;
    effectiveEventNumber: number;
    fromWeightBand?: string;
    toWeightBand?: string;
    promotedAt: string;
    note?: string;
  }[];
  weightClassHistory?: {
    eventNumber: number;
    weightBand: string;
    experienceLevel: string;
    reason?: string;
    recordedAt: string;
  }[];
}) {
  const [state, formAction, pending] = useActionState(recordAthletePromotionAction, initialState);
  const genderWeightOptions = weightBandOptionsForGender(gender ?? "");

  return (
    <section className="manga-panel space-y-5 p-5 sm:p-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-red">Championship Rules</p>
        <h2 className="text-display mt-1 text-xl font-semibold">Belt Promotion &amp; Weight-Class Lock</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Current belt: <strong>{currentBelt || "—"}</strong> · Locked weight class:{" "}
          <strong>{lockedWeightBand || "Not locked yet (locks on Event 1 registration)"}</strong>. Promoted athletes
          carry 1 participation point per prior event into Intermediate; promotion before Event 2 allows choosing a new
          weight class and staying Superfight-eligible; promotion after Event 2 disqualifies Superfight (Event 3 becomes
          optional for the ₹5,000 prize only).
        </p>
      </div>

      <form action={formAction} className="space-y-3 border-t border-black/10 pt-4">
        <input type="hidden" name="userId" value={userId} />
        {state.error ? <p className="text-sm text-primary">{state.error}</p> : null}
        {state.message ? <p className="text-sm text-emerald-700">{state.message}</p> : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
            <span>Promoted To Belt</span>
            <select name="toBelt" defaultValue="Blue" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case">
              <option value="Blue">Blue (Intermediate)</option>
              <option value="Purple">Purple (Intermediate)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
            <span>Effective Timing</span>
            <select name="effectiveEventNumber" defaultValue="2" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case">
              <option value="2">Before Event 2 (SF eligible + weight unlock)</option>
              <option value="3">Before Event 3 / After Event 2 (No SF)</option>
              <option value="4">After Superfight Announced (Opponent approval)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
            <span>New Weight Class (optional)</span>
            <select name="toWeightBand" defaultValue="" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case">
              <option value="">Keep current</option>
              {genderWeightOptions ? (
                genderWeightOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))
              ) : (
                <>
                  <optgroup label="Men">
                    {MEN_WEIGHT_BAND_OPTIONS.map((opt) => (
                      <option key={`men-${opt.value}`} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Women">
                    {WOMEN_WEIGHT_BAND_OPTIONS.map((opt) => (
                      <option key={`women-${opt.value}`} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </optgroup>
                </>
              )}
            </select>
          </label>
        </div>

        <label className="block space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Coach / Organiser Note</span>
          <input name="note" placeholder="e.g. Promoted by Head Coach on 12 Dec" className="w-full border-2 border-black bg-white px-2.5 py-1.5 text-xs normal-case" />
        </label>

        <Button type="submit" size="sm" disabled={pending} loading={pending}>
          {pending ? "Recording…" : "Record belt promotion"}
        </Button>
      </form>

      {promotionHistory && promotionHistory.length > 0 ? (
        <div className="border-t border-black/10 pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider">Promotion History</h3>
          <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground">
            {promotionHistory.map((p, idx) => (
              <li key={idx}>
                {p.fromBelt} → <strong>{p.toBelt}</strong> (Effective E{p.effectiveEventNumber}
                {p.toWeightBand && p.toWeightBand !== p.fromWeightBand
                  ? `, weight ${p.fromWeightBand || "—"} → ${p.toWeightBand}`
                  : ""}
                ){p.note ? ` · ${p.note}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {weightClassHistory && weightClassHistory.length > 0 ? (
        <div className="border-t border-black/10 pt-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider">Weight Class History</h3>
          <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground">
            {weightClassHistory.map((w, idx) => (
              <li key={idx}>
                Event {w.eventNumber}: <strong>{w.weightBand}</strong> ({w.experienceLevel})
                {w.reason ? ` — ${w.reason}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
