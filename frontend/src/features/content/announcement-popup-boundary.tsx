import { Suspense } from "react";
import { cachedPublishedContent } from "@/lib/public-reads";
import { AnnouncementPopup } from "./announcement-popup";

async function AnnouncementPopupWithLatest() {
  const announcements = await cachedPublishedContent("ANNOUNCEMENT");
  const latest = announcements[0]
    ? {
        id: String(announcements[0]._id),
        title: announcements[0].title,
        body: announcements[0].body,
        createdAt: new Date(announcements[0].createdAt as Date).toISOString(),
      }
    : null;

  return <AnnouncementPopup announcement={latest} position="above-bot" autoOpenPaths={["/"]} />;
}

/** Isolated Suspense boundary so announcement reads never block the public shell. */
export function AnnouncementPopupBoundary() {
  return (
    <Suspense fallback={null}>
      <AnnouncementPopupWithLatest />
    </Suspense>
  );
}
