"use client";

import { useActionState, useState } from "react";
import { upsertManualRankingAction, type RankingActionState } from "./actions";
import {
  MEN_WEIGHT_BAND_OPTIONS,
  WOMEN_WEIGHT_BAND_OPTIONS,
  weightBandOptionsForGender,
} from "@/features/fighters/weight-bands";
import { Button } from "@/components/ui/button";

const initialState: RankingActionState = {};

export function ManualRankingForm() {
  const [state, formAction, pending] = useActionState(upsertManualRankingAction, initialState);
  const [gender, setGender] = useState<string>("");
  const [weightBand, setWeightBand] = useState<string>("");
  const genderWeightOptions = weightBandOptionsForGender(gender);

  return (
    <form action={formAction} className="space-y-3 border-2 border-black bg-white p-4 shadow-[5px_5px_0_0_#000]">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-red">Manual ranking entry</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Name
          <input name="displayName" required className="mt-1 w-full border-2 border-black px-3 py-2" />
        </label>
        <label className="text-sm">
          Rank number
          <input name="rank" type="number" min={1} required defaultValue={1} className="mt-1 w-full border-2 border-black px-3 py-2" />
        </label>
        <label className="text-sm">
          Gender
          <select
            name="gender"
            value={gender}
            onChange={(e) => {
              const nextGender = e.target.value;
              setGender(nextGender);
              const nextOptions = weightBandOptionsForGender(nextGender);
              if (nextOptions && weightBand && !nextOptions.some((opt) => opt.value === weightBand)) {
                setWeightBand("");
              }
            }}
            className="mt-1 w-full border-2 border-black bg-white px-3 py-2"
          >
            <option value="">Select gender</option>
            <option value="MALE">Men</option>
            <option value="FEMALE">Women</option>
          </select>
        </label>
        <label className="text-sm">
          Weight band
          <select
            name="weightBand"
            value={weightBand}
            onChange={(e) => setWeightBand(e.target.value)}
            className="mt-1 w-full border-2 border-black bg-white px-3 py-2"
          >
            <option value="">{gender ? "Select weight class" : "Select gender first"}</option>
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
        <label className="text-sm">
          Experience
          <select name="experienceLevel" className="mt-1 w-full border-2 border-black px-3 py-2">
            <option value=""></option>
            <option value="BEGINNER">Beginner</option>
            <option value="INTERMEDIATE">Intermediate</option>
          </select>
        </label>
        <label className="text-sm">
          Gym / academy
          <input name="gym" className="mt-1 w-full border-2 border-black px-3 py-2" />
        </label>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="published" value="yes" defaultChecked />
        Published on public rankings
      </label>
      <Button
        type="submit"
        disabled={pending}
        loading={pending}
        className="inline-flex min-h-10 border-2 border-black bg-brand-red px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white shadow-[4px_4px_0_0_#000]"
      >
        {pending ? "Saving…" : "Save ranking"}
      </Button>
      {state.error && <p className="text-sm text-brand-red">{state.error}</p>}
      {state.message && <p className="text-sm text-muted-foreground">{state.message}</p>}
    </form>
  );
}
