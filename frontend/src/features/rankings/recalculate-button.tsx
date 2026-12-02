"use client";

import { useActionState } from "react";
import { recalculateRankingsAction, type RankingActionState } from "./actions";
import { Button } from "@/components/ui/button";

const initialState: RankingActionState = {};

export function RecalculateRankingsButton() {
  const [state, formAction, pending] = useActionState(recalculateRankingsAction, initialState);

  return (
    <form action={formAction} className="mb-6">
      <Button type="submit" disabled={pending} loading={pending}>{pending ? "Recalculating…" : "Recalculate rankings"}</Button>
      {state.message && <p className="text-sm text-brand-cyan mt-2">{state.message}</p>}
      {state.error && <p className="text-sm text-primary mt-2">{state.error}</p>}
      <p className="text-xs text-muted-foreground mt-2">
        Match points: Gold +5, Silver +3, Bronze +2, competed +1. Medals need 4+ in the bracket; Road to Superfight needs 8+ in the weight class. Dual bronze for both semi losers.
      </p>
    </form>
  );
}
