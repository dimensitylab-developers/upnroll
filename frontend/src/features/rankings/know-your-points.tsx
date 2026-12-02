import Image from "next/image";

const PLACES = [
  {
    src: "/rankings/medal-gold-v4.png",
    label: "Gold",
    points: "+5",
    tone: "text-[#b8860b]",
  },
  {
    src: "/rankings/medal-silver-v4.png",
    label: "Silver",
    points: "+3",
    tone: "text-[#5c6670]",
  },
  {
    src: "/rankings/medal-bronze-v4.png",
    label: "Bronze",
    points: "+2",
    tone: "text-[#9a5b2f]",
  },
  {
    src: "/rankings/medal-star-v4.png",
    label: "Competed",
    note: "No medal",
    points: "+1",
    tone: "text-black",
  },
] as const;

/** Road to Superfight match-points legend on the rankings page. */
export function KnowYourPoints() {
  return (
    <section
      aria-labelledby="road-to-superfight-heading"
      className="border-2 border-black bg-white shadow-[5px_5px_0_0_#000]"
    >
      <header className="border-b-2 border-black bg-black px-4 py-3 text-center text-white sm:px-5">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-red">Match points</p>
        <h2
          id="road-to-superfight-heading"
          className="text-display text-2xl font-semibold uppercase leading-none tracking-wide sm:text-3xl"
        >
          Road To Superfight
        </h2>
      </header>

      <ul className="grid grid-cols-2 sm:grid-cols-4">
        {PLACES.map((place, index) => (
          <li
            key={place.label}
            className={`flex flex-col items-center px-3 py-5 text-center sm:px-4 sm:py-6 ${
              index % 2 === 1 ? "border-l border-black/10" : ""
            } ${index > 1 ? "border-t border-black/10 sm:border-t-0" : ""} ${
              index > 0 ? "sm:border-l sm:border-black/10" : ""
            }`}
          >
            <Image
              src={place.src}
              alt=""
              width={1024}
              height={1024}
              className="h-28 w-auto object-contain sm:h-32"
              sizes="128px"
              unoptimized
            />
            <p
              className={`text-display mt-4 text-3xl font-semibold tabular-nums leading-none tracking-wide sm:text-4xl ${place.tone}`}
            >
              {place.points}
            </p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              points
            </p>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wide">{place.label}</p>
            {"note" in place && place.note ? (
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {place.note}
              </p>
            ) : (
              <span className="mt-0.5 block h-4" aria-hidden="true" />
            )}
          </li>
        ))}
      </ul>

      <div className="space-y-2 border-t-2 border-black bg-[#f3efe8] px-4 py-4 text-center text-sm font-semibold leading-relaxed sm:px-6">
        <p>
          <span className="text-brand-red">Medals count only</span> in brackets with at least{" "}
          <span className="text-brand-red">4 athletes</span>.
        </p>
        <p className="text-xs font-medium text-black/70 sm:text-sm">
          Both semi-final losers place 3rd: each gets bronze and +2 ranking points. A weight class qualifies for Road
          to Superfight only with <span className="text-brand-red">8 or more</span> athletes.
        </p>
      </div>
    </section>
  );
}
