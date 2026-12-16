"use server";

import { revalidatePath } from "next/cache";
import { invalidatePublicTags } from "@/lib/public-tags";
import { requireActor } from "@/server/auth/session";
import { approveBracketByes, generateBracket, publishBracket, unpublishBracket } from "@/server/services/bracketService";
import { toAppError } from "@/server/http/errors";

export type BracketActionState = { error?: string; ok?: string };

export async function generateBracketAction(_prevState: BracketActionState, formData: FormData): Promise<BracketActionState> {
  const actor = await requireActor("ADMIN");

  const divisionId = String(formData.get("divisionId") ?? "");
  const eventId = String(formData.get("eventId") ?? "");
  const orderedIds = String(formData.get("orderedRegistrationIds") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const rawMode = String(formData.get("mode") ?? "manual");
  const mode =
    rawMode === "fair"
      ? ({ type: "fair" } as const)
      : rawMode === "random"
        ? ({ type: "random", seed: Number(formData.get("seed") ?? Date.now()) } as const)
        : ({ type: "manual" } as const);

  const rawFormat = String(formData.get("format") ?? "SINGLE_ELIMINATION");
  const format: "SINGLE_ELIMINATION" | "ROUND_ROBIN" =
    rawFormat === "ROUND_ROBIN" ? "ROUND_ROBIN" : "SINGLE_ELIMINATION";

  const rawByePolicy = String(formData.get("byePolicy") ?? "TOP_SEED");
  const byePolicy: "TOP_SEED" | "ORGANISER_REVIEW" | "BALANCED_SPREAD" =
    rawByePolicy === "ORGANISER_REVIEW" || rawByePolicy === "BALANCED_SPREAD"
      ? rawByePolicy
      : "TOP_SEED";

  if (orderedIds.length < 2) {
    return { error: "At least two confirmed participants are required to generate a bracket." };
  }

  try {
    await generateBracket(actor, divisionId, orderedIds, mode, { format, byePolicy });
    invalidatePublicTags([`brackets:${divisionId}`, "schedule"]);
  } catch (err) {
    return { error: toAppError(err).message };
  }

  revalidatePath(`/admin/events/${eventId}/brackets`);
  revalidatePath("/brackets");
  return { ok: "Draft bracket generated." };
}

export async function approveBracketByesAction(_prevState: BracketActionState, formData: FormData): Promise<BracketActionState> {
  const actor = await requireActor("ADMIN");
  const bracketId = String(formData.get("bracketId") ?? "");
  const eventId = String(formData.get("eventId") ?? "");
  const rawPolicy = String(formData.get("byePolicy") ?? "");
  const byePolicy =
    rawPolicy === "TOP_SEED" || rawPolicy === "ORGANISER_REVIEW" || rawPolicy === "BALANCED_SPREAD"
      ? rawPolicy
      : undefined;

  try {
    const updated = await approveBracketByes(actor, bracketId, byePolicy);
    invalidatePublicTags([`brackets:${String(updated.divisionId)}`]);
  } catch (err) {
    return { error: toAppError(err).message };
  }

  revalidatePath(`/admin/events/${eventId}/brackets`);
  return { ok: "BYE allocation approved." };
}

export async function publishBracketAction(_prevState: BracketActionState, formData: FormData): Promise<BracketActionState> {
  const actor = await requireActor("ADMIN");
  const bracketId = String(formData.get("bracketId") ?? "");
  const eventId = String(formData.get("eventId") ?? "");

  try {
    const published = await publishBracket(actor, bracketId);
    invalidatePublicTags([`brackets:${String(published.divisionId)}`, "schedule"]);
  } catch (err) {
    return { error: toAppError(err).message };
  }

  revalidatePath(`/admin/events/${eventId}/brackets`);
  revalidatePath("/brackets");
  return {};
}

export async function unpublishBracketAction(
  _prevState: BracketActionState,
  formData: FormData
): Promise<BracketActionState> {
  const actor = await requireActor("ADMIN");
  const bracketId = String(formData.get("bracketId") ?? "");
  const eventId = String(formData.get("eventId") ?? "");
  const reason = String(formData.get("reason") ?? "");

  try {
    const unpublished = await unpublishBracket(actor, bracketId, reason);
    invalidatePublicTags([`brackets:${String(unpublished.divisionId)}`, "schedule"]);
  } catch (err) {
    return { error: toAppError(err).message };
  }

  revalidatePath(`/admin/events/${eventId}/brackets`);
  revalidatePath("/brackets");
  return { ok: "Bracket unpublished to draft." };
}
