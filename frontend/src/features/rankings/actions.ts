"use server";

import { revalidatePath } from "next/cache";
import { invalidatePublicTags } from "@/lib/public-tags";
import { requireActor } from "@/server/auth/session";
import { recalculateRankings } from "@/server/services/rankingService";
import { upsertManualRanking, deleteManualRanking } from "@/server/services/manualRankingService";
import {
  recordAthletePromotion,
  updateEventPrizeStatus,
  upsertSuperfightOffer,
} from "@/server/services/championshipAdminService";
import { toAppError } from "@/server/http/errors";

export type RankingActionState = { error?: string; message?: string };

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- useActionState requires this (prevState, formData) signature
export async function recalculateRankingsAction(_prevState: RankingActionState, _formData: FormData): Promise<RankingActionState> {
  const actor = await requireActor("ADMIN");

  try {
    const result = await recalculateRankings(actor);
    invalidatePublicTags(["rankings"]);
    revalidatePath("/admin/rankings");
    revalidatePath("/rankings");
    return { message: `Recalculated (v${result.calculationVersion}) for ${result.fighterCount} fighters.` };
  } catch (err) {
    return { error: toAppError(err).message };
  }
}

export async function upsertManualRankingAction(
  _prevState: RankingActionState,
  formData: FormData
): Promise<RankingActionState> {
  const actor = await requireActor("ADMIN");
  try {
    await upsertManualRanking(actor, {
      displayName: String(formData.get("displayName") ?? ""),
      rank: Number(formData.get("rank") ?? 0),
      slug: String(formData.get("slug") ?? ""),
      gender: String(formData.get("gender") ?? ""),
      weightBand: String(formData.get("weightBand") ?? ""),
      experienceLevel: String(formData.get("experienceLevel") ?? ""),
      gym: String(formData.get("gym") ?? ""),
      note: String(formData.get("note") ?? ""),
      published: formData.get("published") === "yes",
    });
    invalidatePublicTags(["rankings"]);
    revalidatePath("/admin/rankings");
    revalidatePath("/rankings");
    return { message: "Manual ranking saved." };
  } catch (err) {
    return { error: toAppError(err).message };
  }
}

export async function deleteManualRankingAction(formData: FormData): Promise<void> {
  const actor = await requireActor("ADMIN");
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  await deleteManualRanking(actor, id);
  invalidatePublicTags(["rankings"]);
  revalidatePath("/admin/rankings");
  revalidatePath("/rankings");
}

export async function recordAthletePromotionAction(
  _prevState: RankingActionState,
  formData: FormData
): Promise<RankingActionState> {
  const actor = await requireActor("ADMIN");
  const userId = String(formData.get("userId") ?? "");
  const rawBelt = String(formData.get("toBelt") ?? "Blue");
  const toBelt: "Blue" | "Purple" = rawBelt === "Purple" ? "Purple" : "Blue";
  const rawEventNum = Number(formData.get("effectiveEventNumber") ?? 2);
  const effectiveEventNumber: 2 | 3 | 4 = rawEventNum === 3 ? 3 : rawEventNum === 4 ? 4 : 2;
  const toWeightBand = String(formData.get("toWeightBand") ?? "").trim() || undefined;
  const note = String(formData.get("note") ?? "").trim();

  try {
    await recordAthletePromotion(actor, {
      userId,
      toBelt,
      effectiveEventNumber,
      toWeightBand,
      note,
    });
    invalidatePublicTags(["rankings", "fighters"]);
    revalidatePath(`/admin/grapplers/${userId}`);
    revalidatePath("/admin/rankings");
    revalidatePath("/rankings");
    return { message: `Belt promotion to ${toBelt} recorded. Recalculate rankings to apply carried points.` };
  } catch (err) {
    return { error: toAppError(err).message };
  }
}

export async function updateEventPrizeStatusAction(formData: FormData): Promise<void> {
  const actor = await requireActor("ADMIN");
  const prizeId = String(formData.get("prizeId") ?? "");
  const rawStatus = String(formData.get("status") ?? "");
  if (!prizeId || (rawStatus !== "APPROVED" && rawStatus !== "PAID" && rawStatus !== "INELIGIBLE")) return;
  await updateEventPrizeStatus(actor, prizeId, rawStatus);
  revalidatePath("/admin/rankings");
}

export async function upsertSuperfightOfferAction(
  _prevState: RankingActionState,
  formData: FormData
): Promise<RankingActionState> {
  const actor = await requireActor("ADMIN");
  const bonusRupeesRaw = String(formData.get("winnerBonusRupees") ?? "").trim();
  const configuredWinnerBonusMinorUnits =
    bonusRupeesRaw !== "" && Number.isFinite(Number(bonusRupeesRaw))
      ? Math.max(0, Math.round(Number(bonusRupeesRaw) * 100))
      : null;

  const opponentResponseRaw = String(formData.get("opponentResponse") ?? "PENDING");
  const opponentResponse =
    opponentResponseRaw === "ACCEPTED" || opponentResponseRaw === "DECLINED" ? opponentResponseRaw : "PENDING";

  const thirdResponseRaw = String(formData.get("thirdRankedResponse") ?? "NOT_OFFERED");
  const thirdRankedResponse =
    thirdResponseRaw === "PENDING" ||
    thirdResponseRaw === "ACCEPTED" ||
    thirdResponseRaw === "DECLINED" ||
    thirdResponseRaw === "UNAVAILABLE"
      ? thirdResponseRaw
      : "NOT_OFFERED";

  try {
    const { resolution } = await upsertSuperfightOffer(actor, {
      gender: String(formData.get("gender") ?? "MALE"),
      weightBand: String(formData.get("weightBand") ?? "65-75"),
      experienceLevel: String(formData.get("experienceLevel") ?? "BEGINNER"),
      promotedAthleteUserId: String(formData.get("promotedAthleteUserId") ?? "").trim(),
      originalOpponentUserId: String(formData.get("originalOpponentUserId") ?? "").trim(),
      thirdRankedUserId: String(formData.get("thirdRankedUserId") ?? "").trim() || null,
      opponentResponse,
      thirdRankedResponse,
      promotedShowMoneyMinorUnits: Math.max(0, Math.round(Number(formData.get("promotedShowMoneyRupees") ?? 0) * 100)),
      opponentShowMoneyMinorUnits: Math.max(0, Math.round(Number(formData.get("opponentShowMoneyRupees") ?? 0) * 100)),
      thirdRankedShowMoneyMinorUnits: Math.max(
        0,
        Math.round(Number(formData.get("thirdRankedShowMoneyRupees") ?? 0) * 100)
      ),
      configuredWinnerBonusMinorUnits,
      notes: String(formData.get("notes") ?? ""),
    });
    revalidatePath("/admin/rankings");
    return { message: `Superfight workflow updated: ${resolution.status} (${resolution.summary})` };
  } catch (err) {
    return { error: toAppError(err).message };
  }
}
