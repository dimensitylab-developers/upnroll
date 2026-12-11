import type { Metadata } from "next";
import { cachedPublishedContent } from "@/lib/public-reads";
import { AnnouncementsBoard } from "@/features/content/announcements-board";

export const metadata: Metadata = { title: "Announcements" };

export default async function PublicAnnouncementsPage() {
  const announcements = await cachedPublishedContent("ANNOUNCEMENT");
  const items = announcements.map((a) => ({
    id: String(a._id),
    title: a.title,
    body: a.body,
    createdAt: new Date(a.createdAt as Date).toISOString(),
  }));

  return (
    <main className="route-enter min-h-screen bg-background halftone-bg px-4 pt-5 pb-14 sm:px-6 sm:pt-7 sm:pb-16">
      <div className="mx-auto max-w-4xl">
        <div className="mb-5 sm:mb-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
            Official updates
          </p>
          <h1 className="mt-1.5 inline-flex max-w-full items-stretch -skew-x-12 border-2 border-black shadow-[6px_6px_0_0_#000]">
            <span className="w-3 bg-brand-red sm:w-4" aria-hidden="true" />
            <span className="bg-brand-red px-5 py-2 text-display text-2xl font-semibold uppercase tracking-wide text-white sm:px-7 sm:py-2.5 sm:text-4xl">
              <span className="inline-block skew-x-12">Announcements</span>
            </span>
            <span className="w-6 bg-brand-red sm:w-10" aria-hidden="true" />
          </h1>
        </div>

        <AnnouncementsBoard items={items} />
      </div>
    </main>
  );
}
