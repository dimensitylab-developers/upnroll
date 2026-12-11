"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { AnnouncementBody } from "./announcement-body";
import { announcementPlainPreview } from "./announcement-text";

export type AnnouncementItem = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function AnnouncementsBoard({ items }: { items: AnnouncementItem[] }) {
  const [openPastId, setOpenPastId] = useState<string | null>(null);

  if (items.length === 0) {
    return (
      <div className="border-[3px] border-black bg-white p-6 shadow-[8px_8px_0_0_#000] sm:p-8">
        <p className="text-sm leading-relaxed text-muted-foreground">
          No announcements published yet. Official tournament updates will appear here.
        </p>
      </div>
    );
  }

  const [latest, ...past] = items;

  return (
    <div className="space-y-10">
      {/* Latest Announcement — always shown in full */}
      <article className="overflow-hidden border-[3px] border-black bg-white shadow-[8px_8px_0_0_#000]">
        <div className="h-2.5 bg-brand-red" aria-hidden="true" />
        <div className="p-5 sm:p-7">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="bg-brand-red px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white">
              Latest Announcement
            </span>
            <time
              dateTime={latest.createdAt}
              className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground"
            >
              {formatDate(latest.createdAt)}
            </time>
          </div>

          <h2 className="text-display mt-3 text-2xl font-semibold uppercase leading-snug tracking-wide text-foreground sm:text-3xl">
            {latest.title}
          </h2>

          <div className="my-4 border-t border-dashed border-black/25" />

          <AnnouncementBody text={latest.body} />
        </div>
      </article>

      {/* Past Announcements — compact cards that expand to full preview on click */}
      {past.length > 0 ? (
        <section aria-labelledby="past-announcements-heading" className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2
              id="past-announcements-heading"
              className="inline-flex items-center gap-2 border-2 border-black bg-black px-3.5 py-1.5 text-display text-sm font-semibold uppercase tracking-[0.16em] text-white shadow-[4px_4px_0_0_var(--color-brand-red)]"
            >
              Past Announcements ({past.length})
            </h2>
            <p className="text-xs font-medium text-muted-foreground">Click any item to view full details</p>
          </div>

          <div className="space-y-3">
            {past.map((item) => {
              const isOpen = openPastId === item.id;
              const preview = announcementPlainPreview(item.body);

              return (
                <article
                  key={item.id}
                  className={cn(
                    "overflow-hidden border-2 border-black bg-white transition-shadow duration-200",
                    isOpen ? "shadow-[6px_6px_0_0_var(--color-brand-red)]" : "shadow-[5px_5px_0_0_#000]"
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenPastId(isOpen ? null : item.id)}
                    className="flex w-full items-start justify-between gap-4 bg-transparent px-4 py-4 text-left transition-colors hover:bg-black/[0.03] sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <time
                        dateTime={item.createdAt}
                        className="inline-block text-[10px] font-bold uppercase tracking-[0.18em] text-brand-red"
                      >
                        {formatDate(item.createdAt)}
                      </time>
                      <h3 className="text-display mt-1 text-lg font-semibold uppercase leading-snug tracking-wide text-foreground">
                        {item.title}
                      </h3>
                      {!isOpen && preview ? (
                        <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{preview}</p>
                      ) : null}
                    </div>
                    <span
                      className={cn(
                        "mt-1 inline-flex shrink-0 items-center gap-1 border-2 border-black px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition-colors",
                        isOpen ? "bg-brand-red text-white" : "bg-[#f7f4ef] text-foreground"
                      )}
                    >
                      <span>{isOpen ? "Hide" : "View"}</span>
                      <ChevronDown
                        className={cn("size-3.5 transition-transform duration-200", isOpen && "rotate-180")}
                        aria-hidden="true"
                      />
                    </span>
                  </button>

                  <div
                    className={cn(
                      "grid transition-[grid-template-rows] duration-200 ease-out",
                      isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                    )}
                  >
                    <div className="overflow-hidden">
                      <div className="px-4 pb-5 sm:px-5 sm:pb-6">
                        <div className="mb-3.5 border-t border-dashed border-black/25" />
                        <AnnouncementBody text={item.body} />
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
