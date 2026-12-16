"use client";

import { useActionState } from "react";
import { approveBracketByesAction, type BracketActionState } from "./actions";
import { Button } from "@/components/ui/button";

const initialState: BracketActionState = {};

export function ApproveByesButton({
  eventId,
  bracketId,
  byePolicy,
  approvedAt,
}: {
  eventId: string;
  bracketId: string;
  byePolicy: string;
  approvedAt?: Date | string | null;
}) {
  const [state, formAction, pending] = useActionState(approveBracketByesAction, initialState);

  return (
    <form action={formAction} className="mt-3 flex flex-wrap items-center gap-3">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="bracketId" value={bracketId} />
      <input type="hidden" name="byePolicy" value={byePolicy} />
      <Button type="submit" size="sm" variant="outline" disabled={pending} loading={pending}>
        {approvedAt ? "Re-confirm BYE approval" : "Approve BYE allocation"}
      </Button>
      {approvedAt ? (
        <span className="text-xs text-muted-foreground">
          Approved {new Date(approvedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
        </span>
      ) : (
        <span className="text-xs font-medium text-brand-red">Pending organiser review</span>
      )}
      {state.error ? <span className="text-xs text-primary">{state.error}</span> : null}
      {state.ok ? <span className="text-xs text-emerald-700">{state.ok}</span> : null}
    </form>
  );
}
