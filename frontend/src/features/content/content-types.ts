// Client-safe copy  src/server/models/ContentEntry.ts pulls in Mongoose,
// which must never be imported from a "use client" component.
export const CONTENT_TYPE_OPTIONS = ["FAQ", "ANNOUNCEMENT", "POLICY", "INSTAGRAM_UPDATE"] as const;

export type ContentTypeOption = (typeof CONTENT_TYPE_OPTIONS)[number];

export const CONTENT_TYPE_LABELS: Record<ContentTypeOption, string> = {
  FAQ: "FAQ",
  ANNOUNCEMENT: "Announcement",
  POLICY: "Policy",
  INSTAGRAM_UPDATE: "Instagram Update",
};
