export function PageLoader() {
  return (
    <div
      className="fixed inset-0 z-[80] bg-background halftone-bg"
      role="status"
      aria-live="polite"
      aria-label="Loading Up 'n Roll"
    >
      <div className="absolute left-1/2 top-1/2 flex w-full max-w-[min(18rem,80vw)] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo-wordmark.png"
          alt="Up 'n Roll"
          width={912}
          height={244}
          className="mx-auto h-14 w-auto max-w-full object-contain object-center sm:h-16"
        />
        <span className="mx-auto block h-1 w-28 overflow-hidden bg-black/10">
          <span className="upnroll-loader-bar block h-full w-1/3 bg-brand-red" />
        </span>
      </div>
    </div>
  );
}
