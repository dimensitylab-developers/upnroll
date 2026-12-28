/**
 * Full-bleed sponsor tape: edge to edge, full red lining, no end caps.
 */

type Logo = {
  name: string;
  src: string;
  /** Optical size: height drives scale; width follows the asset ratio. */
  className: string;
  /** Partner role shown under the logo. */
  role?: string;
  /** Instagram (or other) profile for the partner mark. */
  href?: string;
};

const LOGOS: Logo[] = [
  {
    name: "Up 'n Roll",
    src: "/logo-wordmark.png",
    className: "h-9 w-auto sm:h-11",
  },
  {
    name: "The Perspective Box",
    src: "/sponsors/perspective-box.png?v=2",
    className: "h-10 w-auto sm:h-12",
    role: "Event Coverage Partner",
    href: "https://www.instagram.com/theperspectivebox/",
  },
  {
    name: "Clutch Hydration",
    src: "/sponsors/hydration.png?v=4",
    className: "h-9 w-auto sm:h-11",
    role: "Hydration Partner",
    href: "https://www.instagram.com/clutch_hydration/",
  },
  {
    name: "Project Battlefit",
    src: "/sponsors/project-battlefit.png",
    className: "h-12 w-auto sm:h-14",
    role: "Nutrition Partner",
    href: "https://www.instagram.com/projectbattlefit?hvrq=aXFzMDY2OHo1MTN0",
  },
  {
    name: "Spoden",
    src: "/sponsors/spoden.png",
    className: "h-14 w-auto sm:h-16",
    role: "Dental Care Partner",
    href: "https://www.instagram.com/spodenindia?jplx=MXJnZTJocDdqODc1bg==",
  },
  {
    name: "G.G.O.D",
    src: "/sponsors/ggod.png",
    className: "h-7 w-auto sm:h-8",
    role: "Design Partner",
    href: "https://www.instagram.com/wearggod?gwpx=cWZjNmJtdGQ5ZzJh",
  },
];

const RIBBON = [...LOGOS, ...LOGOS, ...LOGOS];

function Separator() {
  return (
    <span className="mx-7 inline-flex shrink-0 items-center sm:mx-10" aria-hidden="true">
      <span className="h-1.5 w-1.5 rotate-45 bg-brand-red sm:h-2 sm:w-2" />
    </span>
  );
}

function LogoSlot({ logo }: { logo: Logo }) {
  const img = (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={logo.src}
      alt={logo.name}
      loading="eager"
      decoding="sync"
      className={`max-w-none object-contain object-center ${logo.className}`}
    />
  );

  const mark = logo.role ? (
    <>
      <span className="flex h-14 items-center justify-center sm:h-16">{img}</span>
      <span className="relative mt-1.5 inline-flex items-center py-1.5 pl-3.5 pr-3">
        <span
          className="pointer-events-none absolute inset-0 inline-flex -skew-x-12 items-stretch shadow-[2px_2px_0_0_#000]"
          aria-hidden="true"
        >
          <span className="w-1 bg-black" />
          <span className="flex-1 border-y-2 border-r-2 border-black bg-brand-red" />
        </span>
        <span className="text-display relative text-[11px] font-bold uppercase leading-none tracking-[0.1em] text-white sm:text-[13px]">
          {logo.role}
        </span>
      </span>
    </>
  ) : (
    img
  );

  if (logo.href) {
    return (
      <a
        href={logo.href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex shrink-0 flex-col items-center justify-center py-1 transition-opacity hover:opacity-80"
        aria-label={`${logo.name} on Instagram`}
      >
        {mark}
      </a>
    );
  }

  return <span className="inline-flex shrink-0 flex-col items-center justify-center py-1">{mark}</span>;
}

function Track({ ariaHidden }: { ariaHidden?: boolean }) {
  return (
    <div className="flex w-max items-center" aria-hidden={ariaHidden || undefined}>
      {RIBBON.map((logo, index) => (
        <span key={`${logo.name}-${index}`} className="inline-flex items-center">
          <LogoSlot logo={logo} />
          <Separator />
        </span>
      ))}
    </div>
  );
}

/** Edge-to-edge sponsor tape with a complete red lining under the full width. */
export function HomeMarquee() {
  return (
    <section className="home-marquee relative z-10 w-full overflow-x-clip py-8 sm:py-10" aria-label="Sponsors">
      <p className="sr-only">Up &apos;n Roll sponsors</p>

      {/* Room for tilt so the lining stays fully visible */}
      <div className="relative w-full py-3 sm:py-4">
        <div className="relative w-[110%] origin-center -translate-x-[5%] -rotate-1 sm:-rotate-[1.15deg]">
          {/* Full red lining: continuous under the whole tape */}
          <div className="absolute inset-x-0 -bottom-2.5 top-2.5 bg-brand-red sm:-bottom-3 sm:top-3" aria-hidden="true" />

          <div className="relative border-y-[3px] border-black bg-white">
            <div
              className="pointer-events-none absolute inset-x-0 top-1.5 border-t border-dashed border-black/20"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-1.5 border-b border-dashed border-black/20"
              aria-hidden="true"
            />

            <div className="relative overflow-hidden">
              <div className="home-marquee-row overflow-hidden py-3 sm:py-3.5">
                <div className="w-max">
                  <div className="home-marquee-track flex w-max">
                    <Track />
                    <Track ariaHidden />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
