"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, Instagram, Megaphone, X } from "lucide-react";
import { announcementPlainPreview } from "./announcement-text";
import type { AnnouncementPopupItem } from "./announcement-popup";

export type HeaderInstagramUpdate = {
  id: string;
  title: string;
  url: string;
  createdAt: string;
};

type HeaderUpdatesControlsProps = {
  announcement: AnnouncementPopupItem | null;
  instagramUpdate: HeaderInstagramUpdate | null;
};

const IG_SEEN_STORAGE_KEY = "upnroll:ig-update-seen";
const IG_AUTO_DISMISS_MS = 6000;

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function hasSeenInstagramUpdate(id: string): boolean {
  try {
    return window.sessionStorage.getItem(IG_SEEN_STORAGE_KEY) === id;
  } catch {
    return false;
  }
}

function markInstagramUpdateSeen(id: string) {
  try {
    window.sessionStorage.setItem(IG_SEEN_STORAGE_KEY, id);
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
}

function HeaderUpdatesContent({
  pathname,
  announcement,
  instagramUpdate,
}: {
  pathname: string;
  announcement: AnnouncementPopupItem | null;
  instagramUpdate: HeaderInstagramUpdate | null;
}) {
  const isHome = pathname === "/";
  const isAnnouncementsPage = pathname === "/announcements";

  const [annOpen, setAnnOpen] = useState(false);
  const [annLeaving, setAnnLeaving] = useState(false);

  const [igOpen, setIgOpen] = useState(false);
  const [igLeaving, setIgLeaving] = useState(false);
  const [igAutoDismiss, setIgAutoDismiss] = useState(false);
  const [igPaused, setIgPaused] = useState(false);

  const annCloseTimerRef = useRef<number | null>(null);
  const igShowTimerRef = useRef<number | null>(null);
  const igCloseTimerRef = useRef<number | null>(null);

  const clearPendingTimers = useCallback(() => {
    if (annCloseTimerRef.current !== null) {
      window.clearTimeout(annCloseTimerRef.current);
      annCloseTimerRef.current = null;
    }
    if (igShowTimerRef.current !== null) {
      window.clearTimeout(igShowTimerRef.current);
      igShowTimerRef.current = null;
    }
    if (igCloseTimerRef.current !== null) {
      window.clearTimeout(igCloseTimerRef.current);
      igCloseTimerRef.current = null;
    }
  }, []);

  const closeInstagramToast = useCallback(() => {
    setIgLeaving((currentlyLeaving) => {
      if (currentlyLeaving) return currentlyLeaving;
      if (igCloseTimerRef.current !== null) {
        window.clearTimeout(igCloseTimerRef.current);
      }
      igCloseTimerRef.current = window.setTimeout(() => {
        setIgOpen(false);
        setIgLeaving(false);
        setIgAutoDismiss(false);
        setIgPaused(false);
        igCloseTimerRef.current = null;
      }, 280);
      return true;
    });
  }, []);

  const triggerInstagramPopupOnce = useCallback(
    (delayMs: number) => {
      if (!instagramUpdate || hasSeenInstagramUpdate(instagramUpdate.id)) return;
      if (igShowTimerRef.current !== null) {
        window.clearTimeout(igShowTimerRef.current);
      }
      igShowTimerRef.current = window.setTimeout(() => {
        markInstagramUpdateSeen(instagramUpdate.id);
        setIgLeaving(false);
        setIgPaused(false);
        setIgAutoDismiss(true);
        setIgOpen(true);
        igShowTimerRef.current = null;
      }, delayMs);
    },
    [instagramUpdate]
  );

  const dismissAnnouncement = useCallback(() => {
    if (annLeaving) return;
    setAnnLeaving(true);
    if (annCloseTimerRef.current !== null) {
      window.clearTimeout(annCloseTimerRef.current);
    }
    annCloseTimerRef.current = window.setTimeout(() => {
      setAnnOpen(false);
      setAnnLeaving(false);
      annCloseTimerRef.current = null;
      if (isHome) {
        triggerInstagramPopupOnce(220);
      }
    }, 260);
  }, [annLeaving, isHome, triggerInstagramPopupOnce]);

  // Auto-open announcement modal on `/` (or Instagram toast directly if no announcement exists).
  useEffect(() => {
    if (!isHome) return;
    if (announcement) {
      const openTimer = window.setTimeout(() => setAnnOpen(true), 250);
      return () => {
        window.clearTimeout(openTimer);
        clearPendingTimers();
      };
    }
    if (instagramUpdate && !hasSeenInstagramUpdate(instagramUpdate.id)) {
      triggerInstagramPopupOnce(450);
      return () => clearPendingTimers();
    }
    return () => clearPendingTimers();
  }, [isHome, announcement, instagramUpdate, triggerInstagramPopupOnce, clearPendingTimers]);

  // Auto-slide the phone-style Instagram toast back out after 6s (paused on hover).
  useEffect(() => {
    if (!igOpen || !igAutoDismiss || igLeaving || igPaused) return;
    const timer = window.setTimeout(() => closeInstagramToast(), IG_AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [igOpen, igAutoDismiss, igLeaving, igPaused, closeInstagramToast]);

  // Escape dismisses whichever popup is currently visible.
  useEffect(() => {
    if (!annOpen && !igOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (annOpen) {
        dismissAnnouncement();
      } else if (igOpen) {
        closeInstagramToast();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [annOpen, igOpen, dismissAnnouncement, closeInstagramToast]);

  function openAnnouncementModal() {
    if (annCloseTimerRef.current !== null) {
      window.clearTimeout(annCloseTimerRef.current);
      annCloseTimerRef.current = null;
    }
    if (igOpen) {
      setIgOpen(false);
      setIgLeaving(false);
    }
    setAnnLeaving(false);
    setAnnOpen(true);
  }

  function toggleInstagramFromHeader() {
    if (instagramUpdate) {
      markInstagramUpdateSeen(instagramUpdate.id);
    }
    if (igOpen && !igLeaving) {
      closeInstagramToast();
      return;
    }
    if (igCloseTimerRef.current !== null) {
      window.clearTimeout(igCloseTimerRef.current);
      igCloseTimerRef.current = null;
    }
    setIgLeaving(false);
    setIgPaused(false);
    setIgAutoDismiss(false);
    setIgOpen(true);
  }

  function handleReadAnnouncementClick() {
    setAnnOpen(false);
    setAnnLeaving(false);
  }

  function handleInstagramLinkClick() {
    if (instagramUpdate) {
      markInstagramUpdateSeen(instagramUpdate.id);
    }
    setIgOpen(false);
    setIgLeaving(false);
    setIgAutoDismiss(false);
  }

  const preview = announcement ? announcementPlainPreview(announcement.body) : "";
  const canPortal = typeof document !== "undefined";

  return (
    <>
      {/* Header utility icon buttons right beside auth / dashboard / menu */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        {announcement &&
          (isAnnouncementsPage ? (
            <Link
              href="/announcements"
              aria-current="page"
              aria-label={`Latest announcement: ${announcement.title}`}
              title={announcement.title}
              className="relative inline-flex size-9 shrink-0 items-center justify-center border-2 border-black bg-brand-red text-white shadow-[3px_3px_0_0_#000]"
            >
              <Megaphone className="size-4 text-white" aria-hidden="true" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={openAnnouncementModal}
              aria-label={`Open latest announcement: ${announcement.title}`}
              title={`Announcement: ${announcement.title}`}
              className="relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center border-2 border-black bg-brand-red text-white shadow-[3px_3px_0_0_#000] transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0_0_#000]"
            >
              <span
                className="live-pulse absolute right-1 top-1 size-2 rounded-full border border-black bg-white"
                aria-hidden="true"
              />
              <Megaphone className="size-4 text-white" aria-hidden="true" />
            </button>
          ))}

        <button
          type="button"
          onClick={toggleInstagramFromHeader}
          aria-label={instagramUpdate ? `Instagram update: ${instagramUpdate.title}` : "Instagram updates"}
          aria-expanded={igOpen}
          title={instagramUpdate ? `Instagram Update: ${instagramUpdate.title}` : "Instagram Updates"}
          className={`relative inline-flex size-9 shrink-0 cursor-pointer items-center justify-center border-2 border-black bg-black text-white transition-[transform,box-shadow,background-color] duration-150 hover:bg-brand-red ${
            igOpen
              ? "translate-y-0.5 shadow-[1px_1px_0_0_#000]"
              : "shadow-[3px_3px_0_0_var(--color-brand-red)] hover:-translate-y-0.5 hover:shadow-[3px_3px_0_0_#000] active:translate-y-0.5 active:shadow-[1px_1px_0_0_#000]"
          }`}
        >
          {instagramUpdate && (
            <span
              className="live-pulse absolute right-1 top-1 size-2 rounded-full border border-black bg-brand-red"
              aria-hidden="true"
            />
          )}
          <Instagram className="size-4 text-white" aria-hidden="true" />
        </button>
      </div>

      {/* Prominent centered red Announcement modal */}
      {canPortal &&
        announcement &&
        annOpen &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="New announcement"
            className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-6"
          >
            <button
              type="button"
              aria-label="Cut announcement notification"
              onClick={dismissAnnouncement}
              className={`absolute inset-0 bg-black/65 backdrop-blur-[2px] transition-opacity duration-200 ${
                annLeaving ? "opacity-0" : "opacity-100"
              }`}
            />

            <div
              className={`relative z-10 w-full max-w-md overflow-hidden border-[3px] border-black bg-brand-red text-white shadow-[10px_10px_0_0_#000] md:max-w-xl md:shadow-[12px_12px_0_0_#000] lg:max-w-2xl ${
                annLeaving ? "pitch-popup-out" : "pitch-popup-in"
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
                  onClick={dismissAnnouncement}
                  aria-label="Cut announcement notification"
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 border-2 border-white/80 bg-brand-red px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white shadow-[2px_2px_0_0_#fff] transition-transform hover:-translate-y-0.5 active:translate-y-0 md:px-3 md:py-1.5 md:text-xs"
                >
                  <X className="size-3.5" aria-hidden="true" />
                  <span>Cut</span>
                </button>
              </div>

              <Link
                href="/announcements"
                onClick={handleReadAnnouncementClick}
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
          </div>,
          document.body
        )}

      {/* Right-edge phone-style Instagram Update slide-in notification */}
      {canPortal &&
        igOpen &&
        createPortal(
          <div
            role="status"
            aria-live="polite"
            aria-label="Instagram update notification"
            onMouseEnter={() => setIgPaused(true)}
            onMouseLeave={() => setIgPaused(false)}
            className={`fixed left-3 right-3 top-[5.25rem] z-[75] sm:left-auto sm:right-5 sm:top-24 sm:w-[23rem] ${
              igLeaving ? "ig-toast-out" : "ig-toast-in"
            }`}
          >
            <div className="overflow-hidden rounded-2xl border-[3px] border-black bg-black text-white shadow-[6px_6px_0_0_var(--color-brand-red)]">
              <div className="flex items-center justify-between gap-2 border-b border-white/15 px-3.5 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-lg bg-brand-red text-white">
                    <Instagram className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="truncate text-[10px] font-bold uppercase tracking-[0.18em] text-white">
                    Instagram Update
                  </span>
                  {instagramUpdate && <span className="text-[10px] text-white/50">now</span>}
                </div>
                <button
                  type="button"
                  onClick={closeInstagramToast}
                  aria-label="Dismiss Instagram update"
                  className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-white/75 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>

              {instagramUpdate ? (
                <a
                  href={instagramUpdate.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleInstagramLinkClick}
                  className="group block px-4 py-3 text-white transition-colors hover:bg-white/10"
                >
                  <p className="line-clamp-2 text-sm font-bold leading-snug text-white sm:text-[15px]">
                    {instagramUpdate.title}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs font-semibold text-brand-red">
                    <span className="truncate text-white/75">@up.n.roll</span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-white group-hover:underline">
                      <span>Open on Instagram</span>
                      <ExternalLink className="size-3.5 text-brand-red" aria-hidden="true" />
                    </span>
                  </div>
                </a>
              ) : (
                <div className="px-4 py-3.5 text-white">
                  <p className="text-sm font-bold leading-snug text-white">
                    No Instagram updates right now
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-white/70">
                    Check back soon for new Instagram posts and reels from @up.n.roll.
                  </p>
                </div>
              )}

              {igAutoDismiss && instagramUpdate && (
                <div className="h-1 w-full bg-white/15">
                  <div
                    className="ig-toast-fuse h-full bg-brand-red"
                    style={{ animationPlayState: igPaused ? "paused" : "running" }}
                  />
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

/**
 * Header-docked Announcement & Instagram Update controls:
 * - Renders compact Announcement + Instagram icon buttons in the top navigation bar.
 * - On `/`, opens the prominent red Announcement modal automatically; once cut, slides in
 *   the latest published Instagram Update once per session as a phone-style notification
 *   from the right edge before sliding back to the header.
 */
export function HeaderUpdatesControls({ announcement, instagramUpdate }: HeaderUpdatesControlsProps) {
  const pathname = usePathname();

  return (
    <HeaderUpdatesContent
      key={pathname}
      pathname={pathname}
      announcement={announcement}
      instagramUpdate={instagramUpdate}
    />
  );
}
