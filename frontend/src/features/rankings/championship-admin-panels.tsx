"use client";

import { useActionState, useState } from "react";
import { upsertSuperfightOfferAction, type RankingActionState } from "./actions";
import { MEN_WEIGHT_BAND_OPTIONS, WOMEN_WEIGHT_BAND_OPTIONS } from "@/features/fighters/weight-bands";
import { Button } from "@/components/ui/button";

const initialState: RankingActionState = {};

export function SuperfightOfferWorkflowForm() {
  const [state, formAction, pending] = useActionState(upsertSuperfightOfferAction, initialState);
  const [gender, setGender] = useState<"MALE" | "FEMALE">("MALE");
  const [weightBand, setWeightBand] = useState<string>("65-75");

  const weightOptions = gender === "FEMALE" ? WOMEN_WEIGHT_BAND_OPTIONS : MEN_WEIGHT_BAND_OPTIONS;

  return (
    <form action={formAction} className="manga-panel space-y-4 p-5">
      <div>
        <h3 className="text-display text-base font-semibold">
          Post-Announcement Promotion / Superfight Offer Workflow
        </h3>
        <p className="mt-1 text-xs text-muted-foreground">
          If an athlete is promoted after the Superfight is announced: opponent must agree; if declined, offer goes to
          the 3rd-ranked athlete; if nobody agrees, cancel — only the promoted athlete receives show money (no bonus).
        </p>
      </div>

      {state.error ? <p className="text-sm text-primary">{state.error}</p> : null}
      {state.message ? <p className="text-sm text-emerald-700">{state.message}</p> : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Gender</span>
          <select
            name="gender"
            value={gender}
            onChange={(e) => {
              const nextGender = e.target.value === "FEMALE" ? "FEMALE" : "MALE";
              setGender(nextGender);
              const nextOptions = nextGender === "FEMALE" ? WOMEN_WEIGHT_BAND_OPTIONS : MEN_WEIGHT_BAND_OPTIONS;
              if (!nextOptions.some((opt) => opt.value === weightBand)) {
                setWeightBand(nextOptions[0].value);
              }
            }}
            className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case"
          >
            <option value="MALE">Men</option>
            <option value="FEMALE">Women</option>
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Weight Band</span>
          <select
            name="weightBand"
            value={weightBand}
            onChange={(e) => setWeightBand(e.target.value)}
            className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case"
          >
            {weightOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Level</span>
          <select name="experienceLevel" defaultValue="BEGINNER" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case">
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
          </select>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Promoted Athlete User ID</span>
          <input name="promotedAthleteUserId" required placeholder="24-char ObjectId" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case" />
        </label>
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Original Opponent User ID</span>
          <input name="originalOpponentUserId" required placeholder="24-char ObjectId" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case" />
        </label>
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>3rd-Ranked User ID (optional)</span>
          <input name="thirdRankedUserId" placeholder="Optional ObjectId" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case" />
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Original Opponent Response</span>
          <select name="opponentResponse" defaultValue="PENDING" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case">
            <option value="PENDING">Pending</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="DECLINED">Declined</option>
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>3rd-Ranked Replacement Response</span>
          <select name="thirdRankedResponse" defaultValue="NOT_OFFERED" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs normal-case">
            <option value="NOT_OFFERED">Not offered</option>
            <option value="PENDING">Offered — Pending</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="DECLINED">Declined</option>
            <option value="UNAVAILABLE">Unavailable</option>
          </select>
        </label>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Promoted Show Money (₹)</span>
          <input type="number" min="0" name="promotedShowMoneyRupees" defaultValue="0" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs" />
        </label>
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Opponent Show Money (₹)</span>
          <input type="number" min="0" name="opponentShowMoneyRupees" defaultValue="0" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs" />
        </label>
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>3rd-Ranked Show Money (₹)</span>
          <input type="number" min="0" name="thirdRankedShowMoneyRupees" defaultValue="0" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs" />
        </label>
        <label className="space-y-1 text-xs font-semibold uppercase tracking-wider">
          <span>Winner Bonus (₹, optional)</span>
          <input type="number" min="0" name="winnerBonusRupees" placeholder="Organiser set" className="w-full border-2 border-black bg-white px-2 py-1.5 text-xs" />
        </label>
      </div>

      <label className="block space-y-1 text-xs font-semibold uppercase tracking-wider">
        <span>Superfight Rules / Ruling Notes</span>
        <input name="notes" placeholder="Optional Superfight rules or confirmation notes" className="w-full border-2 border-black bg-white px-2.5 py-1.5 text-xs normal-case" />
      </label>

      <Button type="submit" size="sm" disabled={pending} loading={pending}>
        {pending ? "Saving…" : "Record Superfight ruling"}
      </Button>
    </form>
  );
}
