"use client";

import { useActionState, useState } from "react";
import { unpublishBracketAction, type BracketActionState } from "./actions";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from "@/components/ui/alert-dialog";

const initialState: BracketActionState = {};

export function UnpublishBracketButton({
  eventId,
  bracketId,
  hasStartedMatches,
}: {
  eventId: string;
  bracketId: string;
  hasStartedMatches: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(unpublishBracketAction, initialState);

  if (hasStartedMatches) {
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        Unpublish locked — at least one match in this bracket has already started or completed.
      </p>
    );
  }

  return (
    <div className="mt-3">
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="outline">
            Unpublish to draft
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unpublish this bracket to draft?</AlertDialogTitle>
            <AlertDialogDescription>
              This hides the bracket from public pages and cancels pending mat reminders, while keeping all current
              matchups safely in draft. You can republish the exact same bracket or generate a new one anytime before a
              match starts.
            </AlertDialogDescription>
          </AlertDialogHeader>

          {state.error ? <p className="text-sm text-primary">{state.error}</p> : null}

          <form action={formAction} className="space-y-4">
            <input type="hidden" name="eventId" value={eventId} />
            <input type="hidden" name="bracketId" value={bracketId} />

            <label className="block space-y-1 text-xs font-semibold uppercase tracking-wider">
              <span>Reason (saved to Audit Log)</span>
              <input
                name="reason"
                required
                minLength={3}
                placeholder="e.g. Athlete missed weight at weigh-in / seeding update"
                className="w-full border-2 border-black bg-white px-3 py-2 text-xs font-normal normal-case"
              />
            </label>

            <AlertDialogFooter>
              <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
              <Button type="submit" disabled={pending} loading={pending}>
                {pending ? "Unpublishing…" : "Unpublish to draft"}
              </Button>
            </AlertDialogFooter>
          </form>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
