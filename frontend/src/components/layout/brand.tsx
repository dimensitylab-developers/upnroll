import Image from "next/image";

export function BrandMark({ className = "h-10 w-10" }: { className?: string }) {
  return (
    <Image
      src="/logo-mark.png"
      alt=""
      width={40}
      height={40}
      className={`object-contain ${className}`}
    />
  );
}

/** Full original wordmark — use for brand lockups instead of typed “Up 'n Roll”. */
export function BrandWordmark({
  className = "h-10 w-auto",
  alt = "Up 'n Roll",
}: {
  className?: string;
  alt?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo-wordmark.png"
      alt={alt}
      width={912}
      height={244}
      className={`object-contain object-left ${className}`}
    />
  );
}

export function FounderCredit({ className = "" }: { className?: string }) {
  return (
    <address className={`not-italic text-[11px] leading-none text-muted-foreground ${className}`.trim()}>
      Founded by Suketu Bhuva
    </address>
  );
}

/** Static year: Cache Components forbids `new Date()` during prerender of static shells. */
const COPYRIGHT_YEAR = 2026;

export function SiteCopyright({ className = "" }: { className?: string }) {
  return (
    <p className={`space-y-1.5 text-[11px] leading-none text-muted-foreground ${className}`.trim()}>
      <span className="block">© {COPYRIGHT_YEAR} Up &apos;n Roll. All rights reserved.</span>
      <span className="block">A D3 Spectator Brand.</span>
    </p>
  );
}

/** Centered Make in India mark for the footer bar. */
export function FooterAddress({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center justify-center ${className}`.trim()}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/make-in-india.png"
        alt="Make in India"
        width={492}
        height={268}
        className="h-11 w-auto object-contain sm:h-12"
      />
    </div>
  );
}

export function BuiltBy({ className = "" }: { className?: string }) {
  return (
    <p
      className={`inline-flex items-center gap-1.5 text-[11px] leading-none text-muted-foreground ${className}`.trim()}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/dimensity-mark.png" alt="" className="h-3 w-3 object-contain opacity-70" />
      <span>
        Built by{" "}
        <a
          href="https://dimensitylabs.com/"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 transition-colors hover:text-foreground"
        >
          Dimensity Labs
        </a>
      </span>
    </p>
  );
}
