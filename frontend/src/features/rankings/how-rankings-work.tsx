"use client";

import { CircleHelp } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

const STEPS = [
  {
    title: "Enter",
    body: (
      <p className="mt-1 text-sm leading-relaxed">
        Once your registration is confirmed, you appear in your division and weight class.
      </p>
    ),
  },
  {
    title: "Match points",
    body: (
      <p className="mt-1 text-sm leading-relaxed">
        Gold +5, Silver +3, Bronze +2, competed (no medal) +1. Medals only count in brackets with at least 4 athletes.
        These points decide rankings and the Road to Superfight.
      </p>
    ),
  },
  {
    title: "Bronze Medal & Semi-Final Points",
    body: (
      <div className="mt-1 space-y-2 text-sm leading-relaxed">
        <p>
          Each semi-final produces one participant who does not advance to the final, so two bronze medallists are
          recognised. Both receive 2 points each toward the points table.
        </p>
        <p>Their final placing (3rd and 4th) is decided as follows:</p>
        <ul className="list-disc space-y-1 pl-4">
          <li>
            <span className="font-semibold">Submission victories:</span> a participant who has won by submission is
            placed ahead of one who has not, regardless of total match points.
          </li>
          <li>
            <span className="font-semibold">Total match points:</span> if neither participant has a submission victory,
            or both have the same number, the one with the higher total match points takes the higher placing.
          </li>
        </ul>
      </div>
    ),
  },
  {
    title: "Ties",
    body: (
      <p className="mt-1 text-sm leading-relaxed">
        If needed after that: more match points in the semi-final first, then who lasted longer before the loss, then
        the higher seed.
      </p>
    ),
  },
  {
    title: "Superfight",
    body: (
      <p className="mt-1 text-sm leading-relaxed">
        A weight class qualifies for Road to Superfight only with 8 or more athletes. Top 2 earn the spot.
      </p>
    ),
  },
];

/** Short pop-up explainer for the rankings board. */
export function HowRankingsWork() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-2 border-2 border-black bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider shadow-[3px_3px_0_0_#000] transition-transform hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[1px_1px_0_0_#000]"
        >
          <CircleHelp className="size-4 text-brand-red" aria-hidden="true" />
          How rankings work
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto rounded-none border-2 border-black bg-white p-0 shadow-[8px_8px_0_0_#c8102e] [&>button]:text-white [&>button]:opacity-100">
        <DialogHeader className="border-b-2 border-black bg-black px-6 py-4 text-left text-white">
          <DialogTitle className="text-display text-2xl font-semibold uppercase tracking-wide">
            Road to Superfight
          </DialogTitle>
          <DialogDescription className="text-sm text-white/75">
            Match points fill the board. Here is the short version.
          </DialogDescription>
        </DialogHeader>

        <ol className="space-y-4 px-6 py-5">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-4">
              <span className="text-display flex size-8 shrink-0 items-center justify-center bg-brand-red text-lg font-semibold text-white">
                {index + 1}
              </span>
              <div>
                <p className="text-display text-lg font-semibold uppercase leading-none tracking-wide">
                  {step.title}
                </p>
                {step.body}
              </div>
            </li>
          ))}
        </ol>

        <p className="border-t-2 border-black bg-[#f3efe8] px-6 py-3 text-xs leading-relaxed text-black/70">
          Match scoring for positions (takedown, back take, and the rest) stays in the event rules section.
        </p>

        <div className="flex justify-end border-t-2 border-black px-6 py-4">
          <DialogClose asChild>
            <button
              type="button"
              className="border-2 border-black bg-brand-red px-5 py-2 text-xs font-semibold uppercase tracking-wider text-white shadow-[3px_3px_0_0_#000] transition-transform hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[1px_1px_0_0_#000]"
            >
              Got it
            </button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
