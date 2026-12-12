import { z } from "zod";
import { CONTENT_TYPE_OPTIONS } from "./content-types";
import { extractExternalUrl } from "./announcement-text";

const baseContentSchema = z.object({
  type: z.enum(CONTENT_TYPE_OPTIONS),
  title: z.string().trim().min(2, "Enter a title."),
  body: z.string().trim().min(2, "Enter the body text."),
});

function validateInstagramUrl(
  data: { type: (typeof CONTENT_TYPE_OPTIONS)[number]; body: string },
  ctx: z.RefinementCtx
) {
  if (data.type === "INSTAGRAM_UPDATE" && !extractExternalUrl(data.body)) {
    ctx.addIssue({
      code: "custom",
      path: ["body"],
      message: "Enter a valid Instagram URL (e.g. https://www.instagram.com/...).",
    });
  }
}

export const createContentSchema = baseContentSchema.superRefine(validateInstagramUrl);
export type CreateContentInput = z.infer<typeof createContentSchema>;

export const updateContentSchema = baseContentSchema
  .extend({
    entryId: z.string().trim().min(1, "Missing content entry."),
  })
  .superRefine(validateInstagramUrl);
export type UpdateContentInput = z.infer<typeof updateContentSchema>;
