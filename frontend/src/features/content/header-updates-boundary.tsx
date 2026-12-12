import { Suspense } from "react";
import { cachedPublishedContent } from "@/lib/public-reads";
import { extractExternalUrl } from "./announcement-text";
import { HeaderUpdatesControls, type HeaderInstagramUpdate } from "./header-updates-controls";
import type { AnnouncementPopupItem } from "./announcement-popup";

async function HeaderUpdatesWithData() {
  const [announcements, instagramEntries] = await Promise.all([
    cachedPublishedContent("ANNOUNCEMENT"),
    cachedPublishedContent("INSTAGRAM_UPDATE"),
  ]);

  const latestAnnouncement: AnnouncementPopupItem | null = announcements[0]
    ? {
        id: String(announcements[0]._id),
        title: announcements[0].title,
        body: announcements[0].body,
        createdAt: new Date(announcements[0].createdAt as Date).toISOString(),
      }
    : null;

  let latestInstagram: HeaderInstagramUpdate | null = null;
  for (const entry of instagramEntries) {
    const url = extractExternalUrl(entry.body);
    if (url) {
      latestInstagram = {
        id: String(entry._id),
        title: entry.title,
        url,
        createdAt: new Date(entry.createdAt as Date).toISOString(),
      };
      break;
    }
  }

  return (
    <HeaderUpdatesControls announcement={latestAnnouncement} instagramUpdate={latestInstagram} />
  );
}

/** Isolated Suspense boundary so header update reads never block the public shell. */
export function HeaderUpdatesBoundary() {
  return (
    <Suspense fallback={null}>
      <HeaderUpdatesWithData />
    </Suspense>
  );
}
