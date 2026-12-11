import Link from "next/link";
import { Instagram } from "lucide-react";
import { BuiltBy, FooterAddress, FounderCredit, SiteCopyright } from "./brand";
import type { SiteContact } from "./site-contact";
import { SITE_CONTACT } from "./site-contact";

const EXPLORE = [
  { href: "/about", label: "About Us" },
  { href: "/events", label: "Events" },
  { href: "/brackets", label: "Brackets" },
  { href: "/rankings", label: "Rankings" },
] as const;

const HOUSE = [
  { href: "/faq", label: "FAQ" },
  { href: "/seminars", label: "Seminars" },
  { href: "/store", label: "Store" },
  { href: "/policies", label: "Policies" },
] as const;

function FooterHeading({ children }: { children: string }) {
  return (
    <p className="mb-4 inline-flex rounded-full border border-white/20 bg-brand-red/90 px-3.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-white shadow-[0_8px_24px_-12px_rgba(200,16,46,0.9)] backdrop-blur-md">
      {children}
    </p>
  );
}

/** Inline SVG so the flag renders everywhere (flag emoji do not render on Windows). */
function IndiaFlag() {
  return (
    <svg
      viewBox="0 0 30 20"
      className="h-4 w-6 shrink-0 rounded-[2px] border border-black/15"
      role="img"
      aria-label="Flag of India"
    >
      <rect width="30" height="20" fill="#fff" />
      <rect width="30" height="6.67" fill="#FF9933" />
      <rect y="13.33" width="30" height="6.67" fill="#138808" />
      <circle cx="15" cy="10" r="2.6" fill="none" stroke="#000080" strokeWidth="0.7" />
      <circle cx="15" cy="10" r="0.5" fill="#000080" />
    </svg>
  );
}

export function SiteFooter({ contact = SITE_CONTACT }: { contact?: SiteContact }) {
  const hasEmail = Boolean(contact.email);

  return (
    <footer className="relative overflow-hidden text-white">
      {/* Soft dark field + glow (not a flat black slab) */}
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_10%_-10%,rgba(200,16,46,0.35),transparent_55%),radial-gradient(90%_70%_at_90%_20%,rgba(255,255,255,0.08),transparent_50%),linear-gradient(180deg,#0a0a0a_0%,#141414_55%,#0b0b0b_100%)]" />
      <div
        className="pointer-events-none absolute -left-24 top-8 h-56 w-56 rounded-full bg-brand-red/25 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -right-16 bottom-10 h-48 w-48 rounded-full bg-white/10 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-12">
        <div className="rounded-[2rem] border border-white/20 bg-white/[0.08] p-6 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18),0_24px_80px_-32px_rgba(0,0,0,0.85)] backdrop-blur-2xl sm:p-8 lg:rounded-[2.5rem] lg:p-10">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1.35fr)] lg:gap-12">
            <div>
              <div className="inline-flex flex-col items-start">
                <Link
                  href="/"
                  aria-label="Up 'n Roll home"
                  className="inline-flex items-center gap-3 rounded-2xl border border-white/40 bg-white/95 px-3 py-2.5 shadow-[0_12px_40px_-18px_rgba(200,16,46,0.75)] transition-transform hover:-translate-y-0.5 sm:gap-4 sm:rounded-3xl sm:px-4 sm:py-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo-mark.png" alt="" className="h-11 w-auto object-contain sm:h-12" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/logo-wordmark.png" alt="Up 'n Roll" className="h-11 w-auto sm:h-12" />
                </Link>
                <div className="mt-5">
                  <div className="inline-flex -skew-x-12 items-stretch shadow-[4px_4px_0_0_#000]">
                    <span className="w-2 bg-white" aria-hidden="true" />
                    <span className="bg-brand-red px-3.5 py-1.5 text-display text-xs font-bold uppercase tracking-[0.22em] text-white sm:text-sm">
                      <span className="inline-block skew-x-12">Earn Your Roll</span>
                    </span>
                    <span className="w-4 bg-black" aria-hidden="true" />
                  </div>
                </div>
                <div className="mt-5 flex h-[66px] w-0 min-w-full items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black px-2.5 py-1.5 shadow-[0_12px_40px_-18px_rgba(200,16,46,0.75)] sm:h-[74px] sm:rounded-3xl sm:px-3 sm:py-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/sponsors/d3-spectator.jpg"
                    alt="D3 Spectator"
                    className="h-full w-full object-contain"
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
              <div>
                <FooterHeading>Explore</FooterHeading>
                <ul className="space-y-1.5">
                  {EXPLORE.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="inline-flex rounded-full px-2.5 py-1 text-sm font-semibold text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <FooterHeading>Find us</FooterHeading>
                <ul className="space-y-1.5">
                  {HOUSE.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="inline-flex rounded-full px-2.5 py-1 text-sm font-semibold text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="sm:col-span-2 lg:col-span-1">
                <FooterHeading>Contact</FooterHeading>
                <a
                  href={contact.instagramUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-3xl border border-white/25 bg-white/95 p-4 text-black shadow-[0_16px_48px_-24px_rgba(200,16,46,0.7)] backdrop-blur-md transition-transform hover:-translate-y-0.5"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-red">Instagram</p>
                  <p className="mt-2 inline-flex items-center gap-2 text-base font-semibold sm:text-lg">
                    <Instagram className="h-5 w-5 shrink-0 text-brand-red" aria-hidden="true" strokeWidth={2.25} />
                    <span>@{contact.instagramHandle}</span>
                  </p>
                  {hasEmail && <p className="mt-2 text-sm text-neutral-600">{contact.email}</p>}
                </a>
                <div className="mt-3 rounded-3xl border border-white/25 bg-white/95 p-4 text-black shadow-[0_16px_48px_-24px_rgba(200,16,46,0.7)] backdrop-blur-md">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-red">Address</p>
                  <address className="mt-2 inline-flex items-center gap-2 text-base font-semibold not-italic sm:text-lg">
                    <span>India</span>
                    <IndiaFlag />
                  </address>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="relative border-t-2 border-black bg-white text-foreground">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-4 px-4 py-4 text-center sm:grid-cols-3 sm:gap-4 sm:px-6 sm:text-left lg:px-8">
          <div className="flex flex-col items-center gap-1.5 sm:items-start">
            <SiteCopyright />
            <FounderCredit />
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-semibold text-muted-foreground sm:justify-start">
              <Link href="/privacy-policy" className="underline underline-offset-2 transition-colors hover:text-brand-red">
                Privacy Policy
              </Link>
              <span aria-hidden="true">·</span>
              <Link href="/terms" className="underline underline-offset-2 transition-colors hover:text-brand-red">
                Terms &amp; Conditions
              </Link>
            </div>
          </div>
          <FooterAddress />
          <div className="flex justify-center sm:justify-end">
            <BuiltBy />
          </div>
        </div>
      </div>
    </footer>
  );
}
