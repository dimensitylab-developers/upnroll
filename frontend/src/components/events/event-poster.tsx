import Image from "next/image";
import Link from "next/link";
import { MapPin } from "lucide-react";

const EVENT_BANNERS: Record<string, string> = {
  "up-n-roll-superfight-series": "/banners/up-n-roll-no-gi-2.jpg",
};

export function EventPoster({
  eventId,
  name,
  slug,
  date,
  line,
  venue,
  statusLine,
  registerUntil,
  canRegister,
}: {
  eventId: string;
  name: string;
  slug: string;
  date: string;
  line?: string;
  venue: string;
  statusLine: string;
  registerUntil: string | null;
  canRegister: boolean;
}) {
  const banner = EVENT_BANNERS[slug] ?? null;
  const venueLabel = venue || (slug === "up-n-roll-superfight-series" ? "Mumbai" : "");

  return (
    <article className="border-2 border-black bg-white shadow-[8px_8px_0_0_#000]">
      {banner ? (
        <div className="relative aspect-[16/10] w-full overflow-hidden border-b-2 border-black bg-black sm:aspect-[21/9]">
          <Image
            src={banner}
            alt={`${name} event banner`}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 72rem"
            className="object-cover object-top"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 px-6 py-6 text-white sm:px-10 sm:py-8">
            {slug === "up-n-roll-superfight-series" ? (
              <div className="mb-2 flex flex-wrap items-center gap-3">
                <span className="-rotate-2 border-2 border-black bg-brand-red px-2.5 py-1 text-display text-xl font-semibold shadow-[3px_3px_0_0_#000]">
                  #2
                </span>
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-red">Next event · Match</p>
              </div>
            ) : (
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-red">Next event</p>
            )}
            <p className="text-display mt-2 text-xl font-semibold sm:text-2xl">{date}</p>
            <h2 className="text-display mt-2 max-w-3xl text-3xl font-semibold leading-tight sm:text-5xl">{name}</h2>
            {line && <p className="mt-3 text-sm text-white/85">{line}</p>}
          </div>
        </div>
      ) : (
        <div className="bg-black px-6 py-8 text-white sm:px-10 sm:py-10">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-red">Next event</p>
          <p className="text-display mt-4 text-2xl font-semibold sm:text-3xl">{date}</p>
          <h2 className="text-display mt-2 max-w-3xl text-4xl font-semibold leading-[0.95] sm:text-6xl">{name}</h2>
          {line && <p className="mt-4 text-sm text-white/80">{line}</p>}
        </div>
      )}

      <div className="px-6 py-8 sm:px-10 sm:py-10">
        <p className="max-w-xl text-sm leading-relaxed">{statusLine}</p>
        {registerUntil && <p className="mt-2 text-sm">Registration closes {registerUntil}.</p>}
        <Link
          href={`/events/${slug}#rules`}
          prefetch
          className="group mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-red transition-colors hover:text-black"
        >
          <span className="underline decoration-brand-red decoration-2 underline-offset-4 transition-colors group-hover:decoration-black">
            Read the rules
          </span>
          <span aria-hidden="true">→</span>
        </Link>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/events/${slug}`}
              prefetch
              className="inline-flex border-2 border-black bg-white px-4 py-2 text-sm font-semibold shadow-[4px_4px_0_0_#000] transition-colors active:bg-brand-red/10"
            >
              Open full event
            </Link>
            {canRegister ? (
              <Link
                href={`/grappler/registrations/new?event=${encodeURIComponent(eventId)}`}
                className="inline-flex border-2 border-black bg-brand-red px-4 py-2 text-sm font-semibold text-white shadow-[4px_4px_0_0_#000]"
              >
                Register to compete
              </Link>
            ) : null}
          </div>
          {venueLabel ? (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venueLabel)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold underline decoration-brand-red decoration-2 underline-offset-4 hover:text-brand-red"
            >
              <MapPin className="size-4 shrink-0 text-brand-red" aria-hidden="true" />
              {venueLabel}
            </a>
          ) : null}
        </div>
      </div>
    </article>
  );
}
