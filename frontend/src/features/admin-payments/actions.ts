"use server";

import { revalidatePath } from "next/cache";
import { requireActor } from "@/server/auth/session";
import { approvePayment, rejectPayment } from "@/server/services/paymentService";
import type { BankTransferInput } from "@/server/services/paymentApprovalLogic";
import { toAppError } from "@/server/http/errors";

export type AdminPaymentActionState = { error?: string; success?: boolean };

function parseTransfersJson(raw: string): BankTransferInput[] | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("Invalid bank transfer list format.");
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return undefined;
  return parsed.map((item) => {
    const rec = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return {
      amountMinorUnits: Number(rec.amountMinorUnits),
      utr: typeof rec.utr === "string" ? rec.utr : null,
    };
  });
}

export async function approvePaymentAction(
  _prevState: AdminPaymentActionState,
  formData: FormData
): Promise<AdminPaymentActionState> {
  let actor;
  try {
    actor = await requireActor("ADMIN");
  } catch (err) {
    return { error: toAppError(err).message };
  }

  const paymentId = String(formData.get("paymentId") ?? "");
  const note = String(formData.get("note") ?? "");
  const manualOverrideNoUtr = formData.get("manualOverrideNoUtr") === "yes";
  const confirmManualRisk = formData.get("confirmManualRisk") === "yes";
  const manualOverrideReason = String(formData.get("manualOverrideReason") ?? "");
  const transfersRaw = String(formData.get("transfersJson") ?? "");

  let transfers: BankTransferInput[] | undefined;
  try {
    transfers = parseTransfersJson(transfersRaw);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Invalid bank transfer entries." };
  }

  try {
    await approvePayment(actor, paymentId, {
      note,
      manualOverrideNoUtr,
      confirmManualRisk,
      manualOverrideReason,
      transfers,
    });
  } catch (err) {
    return { error: toAppError(err).message };
  }

  revalidatePath("/admin/payments");
  revalidatePath("/admin/audit");
  return { success: true };
}

export async function rejectPaymentAction(
  _prevState: AdminPaymentActionState,
  formData: FormData
): Promise<AdminPaymentActionState> {
  let actor;
  try {
    actor = await requireActor("ADMIN");
  } catch (err) {
    return { error: toAppError(err).message };
  }
  const paymentId = String(formData.get("paymentId") ?? "");
  const note = String(formData.get("note") ?? "");

  try {
    await rejectPayment(actor, paymentId, note);
  } catch (err) {
    return { error: toAppError(err).message };
  }

  revalidatePath("/admin/payments");
  revalidatePath("/admin/audit");
  return { success: true };
}
