export type AnnouncementSegment =
  | { type: "text"; value: string }
  | { type: "highlight"; value: string }
  | { type: "link"; label: string; href: string; external: boolean };

const TOKEN_REGEX =
  /\[([^\]]+)\]\(((?:https?:\/\/|www\.|\/)[^\s)]+)\)|\*\*([^*]+?)\*\*|((?:https?:\/\/|www\.)[^\s<>]+)/gi;

const TRAILING_PUNCTUATION = /[.,;:!?'"}\]]+$/;

function normalizeLinkTarget(raw: string): { href: string; external: boolean } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Safe internal app path (starts with single "/", never "//" protocol-relative)
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || /[\s\\]/.test(trimmed)) return null;
    return { href: trimmed, external: false };
  }

  const withProtocol = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;
  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname || !parsed.hostname.includes(".")) return null;
    return { href: parsed.toString(), external: true };
  } catch {
    return null;
  }
}

function splitTrailingUrlPunctuation(raw: string): { url: string; trailing: string } {
  let url = raw;
  let trailing = "";

  while (url.length > 0) {
    const punctMatch = url.match(TRAILING_PUNCTUATION);
    if (punctMatch) {
      trailing = punctMatch[0] + trailing;
      url = url.slice(0, -punctMatch[0].length);
      continue;
    }
    if (url.endsWith(")")) {
      const opens = (url.match(/\(/g) ?? []).length;
      const closes = (url.match(/\)/g) ?? []).length;
      if (closes > opens) {
        trailing = ")" + trailing;
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }

  return { url, trailing };
}

/**
 * Tokenizes announcement body copy into plain text, `**highlighted**` spans,
 * and safe links:
 * - Named external or internal links: `[Label](https://...)`, `[Label](www....)`, `[Label](/rankings)`
 * - Bare URLs: `https://...`, `http://...`, `www....`
 */
export function parseAnnouncementText(text: string): AnnouncementSegment[] {
  if (!text) return [];

  const segments: AnnouncementSegment[] = [];
  let lastIndex = 0;

  const pushText = (value: string) => {
    if (!value) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.type === "text") {
      prev.value += value;
    } else {
      segments.push({ type: "text", value });
    }
  };

  for (const match of text.matchAll(TOKEN_REGEX)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      pushText(text.slice(lastIndex, start));
    }

    const [full, mdLabel, mdHref, boldText, bareUrl] = match;

    if (mdLabel && mdHref) {
      const normalized = normalizeLinkTarget(mdHref);
      if (normalized) {
        segments.push({
          type: "link",
          label: mdLabel,
          href: normalized.href,
          external: normalized.external,
        });
      } else {
        pushText(full);
      }
    } else if (boldText && boldText.trim().length > 0) {
      segments.push({ type: "highlight", value: boldText });
    } else if (bareUrl) {
      const { url, trailing } = splitTrailingUrlPunctuation(bareUrl);
      const normalized = normalizeLinkTarget(url);
      if (normalized) {
        segments.push({
          type: "link",
          label: url,
          href: normalized.href,
          external: normalized.external,
        });
        pushText(trailing);
      } else {
        pushText(full);
      }
    } else {
      pushText(full);
    }

    lastIndex = start + full.length;
  }

  if (lastIndex < text.length) {
    pushText(text.slice(lastIndex));
  }

  return segments;
}

/** Converts formatted announcement text into clean plain copy for compact previews. */
export function announcementPlainPreview(text: string): string {
  return parseAnnouncementText(text)
    .map((segment) => (segment.type === "link" ? segment.label : segment.value))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** Extracts the first safe http(s) external URL from free-form text (e.g. an Instagram update). */
export function extractExternalUrl(text: string): string | null {
  for (const segment of parseAnnouncementText(text)) {
    if (segment.type === "link" && segment.external) {
      return segment.href;
    }
  }
  return null;
}
