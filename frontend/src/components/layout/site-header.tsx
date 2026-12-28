import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getSession } from "@/server/auth/session";
import { resolveDisplayName } from "@/server/auth/display-name";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { HeaderUpdatesBoundary } from "@/features/content/header-updates-boundary";
import { HeaderLockup } from "./header-lockup";
import { ComicNav } from "./comic-nav";
import { comicCell, comicCellActive, comicCellIdle } from "./comic-cell";
import { MobileNavToggle } from "./mobile-nav-toggle";

const NAV_LINKS = [
  { href: "/about", label: "About Us" },
  { href: "/events", label: "Events" },
  { href: "/brackets", label: "Brackets" },
  { href: "/rankings", label: "Rankings" },
  { href: "/faq", label: "FAQ" },
  { href: "/seminars", label: "Seminars" },
  { href: "/store", label: "Lifestyle" },
];

function AuthControlsFallback() {
  return (
    <>
      <div className="hidden md:flex items-center gap-2">
        <span className={`${comicCell} ${comicCellIdle} pointer-events-none opacity-50`}>Sign In</span>
        <span className={`${comicCell} ${comicCellActive} pointer-events-none opacity-50`}>Sign up</span>
      </div>
      <div className="md:hidden flex items-center gap-2">
        <span className={`${comicCell} ${comicCellIdle} pointer-events-none opacity-50`} aria-hidden="true">
          Sign In
        </span>
        <span className={`${comicCell} ${comicCellIdle} pointer-events-none opacity-50`} aria-hidden="true">
          Menu
        </span>
      </div>
    </>
  );
}

/**
 * Session + open-event chip. Request-scoped for cookies; event list
 * reuses the public `"use cache"` helper (invalidated by event mutations).
 */
async function HeaderSessionChrome() {
  await connection();
  const session = await getSession();
  const dashboardHref = session ? (session.user.role === "ADMIN" ? "/admin" : "/grappler/dashboard") : null;
  const displayName = session
    ? await resolveDisplayName(session.user._id, session.user.email)
    : null;

  return (
    <>
      <div className="hidden items-center gap-2 md:flex">
        {dashboardHref && displayName ? (
          <>
            <Link href={dashboardHref} className={`${comicCell} ${comicCellActive}`}>
              Dashboard
            </Link>
            <SignOutButton
              name={displayName}
              className="h-9 min-h-9 rounded-none border-2 border-black bg-white px-3 text-xs font-semibold uppercase tracking-wider shadow-[3px_3px_0_0_#000] hover:bg-black hover:text-white"
            />
          </>
        ) : (
          <>
            <Link href="/login?from=%2F" className={`${comicCell} ${comicCellIdle}`}>
              Sign In
            </Link>
            <Link href="/register?from=%2F" className={`${comicCell} ${comicCellActive}`}>
              Sign up
            </Link>
          </>
        )}
      </div>

      <MobileNavToggle links={NAV_LINKS} dashboardHref={dashboardHref} displayName={displayName} />
    </>
  );
}

/** Floating comic bar: sticky inset shell, no full-bleed rule line. */
export function SiteHeader() {
  return (
    <div className="pointer-events-none sticky top-0 z-40 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-4 sm:pt-4">
      <header className="pointer-events-auto relative mx-auto max-w-6xl rounded-2xl border-[3px] border-black bg-background halftone-bg shadow-[6px_6px_0_0_#000] sm:rounded-3xl">
        <div className="px-3 sm:px-4 lg:px-5">
          <div className="flex min-h-14 items-center gap-2 py-2 sm:min-h-16 sm:gap-3 sm:py-2.5">
            <HeaderLockup />
            <ComicNav links={NAV_LINKS} />
            <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
              <HeaderUpdatesBoundary />
              <Suspense fallback={<AuthControlsFallback />}>
                <HeaderSessionChrome />
              </Suspense>
            </div>
          </div>
        </div>
      </header>
    </div>
  );
}
