"use client";

import { CircleHelp, ExternalLink } from "lucide-react";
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
      <p className="mt-1.5 text-sm leading-relaxed text-black/80">
        Once your registration is confirmed, you appear in your division and weight class.
      </p>
    ),
  },
  {
    title: "Fair Brackets",
    body: (
      <ul className="mt-1.5 list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-black/80">
        <li>
          Built by our platform, not by favourites, using age, weight, belt, training years, previous grappling record and gym.
        </li>
        <li>Teammates are kept apart early where possible.</li>
        <li>Amateur fighters start in Beginner, pro MMA fighters compete in Intermediate.</li>
      </ul>
    ),
  },
  {
    title: "Match Points",
    body: (
      <p className="mt-1.5 text-sm leading-relaxed text-black/80">
        Gold +5, Silver +3, Bronze +2, competed (no medal) +1. Medals only count in brackets with at least 4 athletes.
        These points decide rankings and the Road to Superfight.
      </p>
    ),
  },
  {
    title: "Bronze Medal & Semi-Final Points",
    body: (
      <div className="mt-1.5 space-y-2 text-sm leading-relaxed text-black/80">
        <p>
          Each semi-final produces one participant who does not advance to the final, so two bronze medallists are
          recognised. Both receive 2 points each toward the points table.
        </p>
        <p>Their final placing (3rd and 4th) is decided as follows:</p>
        <ul className="list-disc space-y-1.5 pl-4">
          <li>
            <span className="font-semibold text-black">Submission victories:</span> a participant who has won by
            submission is placed ahead of one who has not, regardless of total match points.
          </li>
          <li>
            <span className="font-semibold text-black">Total match points:</span> if neither participant has a
            submission victory, or both have the same number, the one with the higher total match points takes the
            higher placing.
          </li>
        </ul>
      </div>
    ),
  },
  {
    title: "Ties",
    body: (
      <p className="mt-1.5 text-sm leading-relaxed text-black/80">
        If needed after that: more match points in the semi-final first, then who lasted longer before the loss, then
        the higher seed.
      </p>
    ),
  },
  {
    title: "Belt Promotion",
    body: (
      <ul className="mt-1.5 list-disc space-y-1.5 pl-4 text-sm leading-relaxed text-black/80">
        <li>
          <span className="font-semibold text-black">Before Event 2:</span> old points become 1 participation point per
          event played. Pick a new weight class and you can still qualify.
        </li>
        <li>
          <span className="font-semibold text-black">Before Event 3:</span> same points rule, but no Superfight in the
          current three-event framework. Event 3 is your choice whether to participate or not.
        </li>
        <li>
          <span className="font-semibold text-black">After all three events:</span> If you are promoted after announcing
          the Superfight, your opponent must agree to the fight. If not, the 3rd-ranked athlete gets it. If nobody
          agrees, it is cancelled and only the promoted athlete will be offered show money. NO BONUS.
        </li>
      </ul>
    ),
  },
  {
    title: "The Superfight",
    body: (
      <div className="mt-1.5 space-y-1.5 text-sm leading-relaxed text-black/80">
        <p>
          The top 2 in each weight class with enough athletes (minimum 8) are offered the Superfight. Superfight athletes
          get show money equal to the entry fees they paid for events played, and the winner takes a bonus.
        </p>
        <p>Superfight rules differ from regular events.</p>
      </div>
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
          className="group inline-flex items-center gap-2 border-2 border-black bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider shadow-[3px_3px_0_0_#000] transition-transform hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[1px_1px_0_0_#000]"
        >
          <CircleHelp
            className="size-4 text-brand-red transition-colors group-hover:text-white"
            aria-hidden="true"
          />
          How rankings work
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto rounded-none border-2 border-black bg-white p-0 shadow-[8px_8px_0_0_#c8102e] sm:max-w-xl [&>button]:text-white [&>button]:opacity-100">
        <DialogHeader className="border-b-2 border-black bg-black px-6 py-4 text-left text-white">
          <DialogTitle className="text-display text-2xl font-semibold uppercase tracking-wide">
            Road to Superfight
          </DialogTitle>
          <DialogDescription className="text-sm text-white/75">
            Match points fill the board. Here is the short version.
          </DialogDescription>
        </DialogHeader>

        <ol className="divide-y divide-black/10 px-6 py-5">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-4 py-4 first:pt-0 last:pb-0">
              <span className="text-display flex size-8 shrink-0 items-center justify-center bg-brand-red text-lg font-semibold text-white">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-display text-lg font-semibold uppercase leading-none tracking-wide">
                  {step.title}
                </p>
                {step.body}
              </div>
            </li>
          ))}
        </ol>

        <p className="border-t-2 border-black bg-[#f3efe8] px-6 py-3 text-xs leading-relaxed text-black/75">
          Match scoring for positions (takedown, back take, and the rest) stays in the event rules section.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-black px-6 py-4">
          <p className="text-xs text-black/75">
            For more information,{" "}
            <a
              href="https://www.instagram.com/p/DgXJ2_fDgwl/?lqvp=MTJnbDJmcWVnbGFvYg=="
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-brand-red underline underline-offset-2 hover:text-black"
            >
              click on this link
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
            .
          </p>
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
