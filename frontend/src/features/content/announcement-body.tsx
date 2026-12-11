import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { parseAnnouncementText } from "./announcement-text";

const LINK_CLASS =
  "break-all font-semibold text-brand-red underline decoration-brand-red/60 decoration-2 underline-offset-2 transition-colors hover:text-foreground hover:decoration-foreground";

export function AnnouncementBody({ text }: { text: string }) {
  const segments = parseAnnouncementText(text);

  return (
    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/85 sm:text-[15px]">
      {segments.map((segment, index) => {
        if (segment.type === "highlight") {
          return (
            <strong
              key={index}
              className="rounded-sm bg-brand-red/12 px-1 py-0.5 font-semibold text-foreground"
            >
              {segment.value}
            </strong>
          );
        }
        if (segment.type === "link") {
          if (!segment.external) {
            return (
              <Link key={index} href={segment.href} className={LINK_CLASS}>
                {segment.label}
              </Link>
            );
          }
          return (
            <a
              key={index}
              href={segment.href}
              target="_blank"
              rel="noopener noreferrer"
              className={LINK_CLASS}
            >
              {segment.label}
              <ExternalLink className="ml-1 inline size-3.5 -translate-y-px" aria-hidden="true" />
            </a>
          );
        }
        return <span key={index}>{segment.value}</span>;
      })}
    </p>
  );
}
