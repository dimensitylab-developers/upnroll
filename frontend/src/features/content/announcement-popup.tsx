"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Megaphone, X } from "lucide-react";
import { announcementPlainPreview } from "./announcement-text";

export type AnnouncementPopupItem = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
};

type AnnouncementPopupProps = {
  announcement: AnnouncementPopupItem | null;
  /** `"above-bot"` places the minimized launcher cleanly above the public ChatbotWidget. */
  position?: "above-bot" | "corner";
  /** Routes where the announcement modal automatically pops up on entry/return. */
  autoOpenPaths?: string[];
};

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function AnnouncementPopupContent({
  announcement,
  position,
  shouldAutoOpen,
}: {
  announcement: AnnouncementPopupItem;
  position: "above-bot" | "corner";
  shouldAutoOpen: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!shouldAutoOpen) return;
    const openTimer = window.setTimeout(() => setOpen(true), 250);
    return () => window.clearTimeout(openTimer);
  }, [shouldAutoOpen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const preview = announcementPlainPreview(announcement.body);

  function openModal() {
    setLeaving(false);
    setOpen(true);
  }

  function dismiss() {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => {
      setOpen(false);
      setLeaving(false);
    }, 260);
  }

  function handleReadClick() {
    setOpen(false);
    setLeaving(false);
  }

  const launcherBottomClass = position === "above-bot" ? "bottom-[6.35rem] sm:bottom-[7rem]" : "bottom-5";

  return (
    <>
      {/* Minimized floating red launcher hovering cleanly above the chatbot */}
      {!open && (
        <button
          type="button"
          onClick={openModal}
          aria-label={`Open latest announcement: ${announcement.title}`}
          title={announcement.title}
          className={`fixed right-[1.125rem] ${launcherBottomClass} z-40 inline-flex size-[3.125rem] cursor-pointer items-center justify-center rounded-full border-2 border-black bg-brand-red text-white shadow-[3px_3px_0_0_#000] transition-transform duration-200 hover:-translate-y-0.5 hover:scale-105 active:translate-y-0 sm:size-14`}
        >
          <span
            className="live-pulse absolute right-1 top-1 size-2 rounded-full border border-black bg-white sm:size-2.5"
            aria-hidden="true"
          />
          <Megaphone className="size-[1.125rem] text-white sm:size-5" aria-hidden="true" />
        </button>
      )}

      {/* Expanded prominent centered red modal */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="New announcement"
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-6"
        >
          <button
            type="button"
            aria-label="Minimize announcement"
            onClick={dismiss}
            className={`absolute inset-0 bg-black/65 backdrop-blur-[2px] transition-opacity duration-200 ${
              leaving ? "opacity-0" : "opacity-100"
            }`}
          />

          <div
            className={`relative z-10 w-full max-w-md overflow-hidden border-[3px] border-black bg-brand-red text-white shadow-[10px_10px_0_0_#000] md:max-w-xl md:shadow-[12px_12px_0_0_#000] lg:max-w-2xl ${
              leaving ? "pitch-popup-out" : "pitch-popup-in"
            }`}
          >
            <div className="flex items-center justify-between gap-3 border-b-[3px] border-black bg-black px-4 py-3 text-white md:px-6 md:py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="live-pulse inline-block size-2.5 shrink-0 rounded-full bg-brand-red" aria-hidden="true" />
                <Megaphone className="size-4 shrink-0 text-brand-red md:size-5" aria-hidden="true" />
                <span className="truncate text-xs font-bold uppercase tracking-[0.18em] text-white md:text-sm">
                  New Announcement
                </span>
              </div>
              <button
                type="button"
                onClick={dismiss}
                aria-label="Cut announcement notification"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 border-2 border-white/80 bg-brand-red px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white shadow-[2px_2px_0_0_#fff] transition-transform hover:-translate-y-0.5 active:translate-y-0 md:px-3 md:py-1.5 md:text-xs"
              >
                <X className="size-3.5" aria-hidden="true" />
                <span>Cut</span>
              </button>
            </div>

            <Link
              href="/announcements"
              onClick={handleReadClick}
              className="group block px-5 py-5 text-white transition-colors hover:bg-black/10 md:px-7 md:py-7 lg:px-8 lg:py-8"
            >
              <time
                dateTime={announcement.createdAt}
                className="inline-block border border-black/30 bg-black/25 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.18em] text-white md:text-xs"
              >
                {formatShortDate(announcement.createdAt)}
              </time>
              <h2 className="text-display mt-3 text-2xl font-bold uppercase leading-[1.08] tracking-wide text-white [text-shadow:2px_2px_0_rgba(0,0,0,0.45)] sm:text-3xl md:text-4xl">
                {announcement.title}
              </h2>
              {preview ? (
                <>
                  <div className="my-3.5 border-t-2 border-dashed border-black/30 md:my-4" />
                  <p className="line-clamp-3 text-sm font-normal leading-relaxed text-white/90 md:line-clamp-4 md:text-base">
                    {preview}
                  </p>
                </>
              ) : null}
              <div className="mt-5 flex items-center justify-between gap-3 md:mt-6">
                <span className="inline-flex -skew-x-12 items-center border-2 border-black bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider text-black shadow-[4px_4px_0_0_#000] transition-transform group-hover:translate-x-0.5 md:px-5 md:py-2.5 md:text-sm">
                  <span className="inline-block skew-x-12">Read announcement →</span>
                </span>
              </div>
            </Link>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Red announcement notification system:
 * - Always pops up automatically as a prominent centered red modal whenever the
 *   user lands on or returns to `autoOpenPaths` (e.g. `/` or `/grappler/dashboard`).
 * - Clicking Cut (or Escape / backdrop) minimizes it into a compact floating red
 *   launcher hovering cleanly above the chatbot icon.
 * - On all other sections (`/events`, `/rankings`, etc.), it stays minimized as
 *   that floating button so users can open it whenever they want.
 * - Hidden on `/announcements` itself.
 */
export function AnnouncementPopup({
  announcement,
  position = "above-bot",
  autoOpenPaths = ["/"],
}: AnnouncementPopupProps) {
  const pathname = usePathname();
  if (!announcement || pathname === "/announcements") return null;

  return (
    <AnnouncementPopupContent
      key={pathname}
      announcement={announcement}
      position={position}
      shouldAutoOpen={autoOpenPaths.includes(pathname)}
    />
  );
}
