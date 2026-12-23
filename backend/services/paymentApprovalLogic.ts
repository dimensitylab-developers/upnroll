import { ValidationError } from "@/server/http/errors";
import type { PaymentApprovalMode } from "@/server/models/PaymentSubmission";

export const MANUAL_APPROVAL_STATUS_LABEL = "Manually Approved – UTR Not Available";
export const MULTI_TRANSFER_APPROVAL_STATUS_LABEL = "Approved – Multiple Transfers";
export const STANDARD_APPROVAL_STATUS_LABEL = "Approved";

const UTR_FORMAT_RE = /^[A-Za-z0-9]{6,30}$/;
const MAX_TRANSFERS_PER_SUBMISSION = 20;
const MIN_MANUAL_REASON_LENGTH = 5;
const MAX_MANUAL_REASON_LENGTH = 500;

export type BankTransferInput = {
  amountMinorUnits: number;
  utr?: string | null;
};

export type NormalizedBankTransfer = {
  amountMinorUnits: number;
  utr: string | null;
};

export type ApprovePaymentOptions = {
  note?: string;
  manualOverrideNoUtr?: boolean;
  confirmManualRisk?: boolean;
  manualOverrideReason?: string;
  transfers?: BankTransferInput[];
};

export type ValidatedPaymentApproval = {
  approvalMode: PaymentApprovalMode;
  approvalStatusLabel: string;
  usedManualOverride: boolean;
  manualOverrideReason: string;
  transfers: NormalizedBankTransfer[];
  totalReceivedMinorUnits: number;
  reviewNote: string;
};

function formatRupees(minorUnits: number): string {
  return `₹${(minorUnits / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Pure backend validator for admin payment approvals:
 * - Preserves normal single-UTR approval unchanged when a valid submitted UTR exists.
 * - Enforces explicit risk confirmation + reason when approving without a UTR.
 * - Enforces exact fee total matching for partial/multiple bank transfers, and requires
 *   the manual override workflow if any transfer is missing a UTR.
 */
export function validatePaymentApproval(input: {
  expectedAmountMinorUnits: number;
  submittedUtr: string | null | undefined;
  options?: ApprovePaymentOptions;
}): ValidatedPaymentApproval {
  const opts = input.options ?? {};
  const expected = input.expectedAmountMinorUnits;
  const submittedUtr = (input.submittedUtr ?? "").trim();
  const manualOverride = Boolean(opts.manualOverrideNoUtr);
  const confirmedRisk = Boolean(opts.confirmManualRisk);
  const manualReason = (opts.manualOverrideReason ?? "").trim();
  const baseNote = (opts.note ?? "").trim();
  const rawTransfers = Array.isArray(opts.transfers) ? opts.transfers : [];

  if (rawTransfers.length > MAX_TRANSFERS_PER_SUBMISSION) {
    throw new ValidationError(`At most ${MAX_TRANSFERS_PER_SUBMISSION} bank transfers can be recorded per payment.`);
  }

  const transfers: NormalizedBankTransfer[] = rawTransfers.map((t, index) => {
    const amount = Number(t.amountMinorUnits);
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new ValidationError(`Transfer #${index + 1} must have a valid positive amount.`);
    }
    const rawUtr = (t.utr ?? "").trim();
    if (rawUtr && !UTR_FORMAT_RE.test(rawUtr)) {
      throw new ValidationError(
        `Transfer #${index + 1} UTR "${rawUtr}" must be 6–30 alphanumeric characters.`
      );
    }
    return {
      amountMinorUnits: amount,
      utr: rawUtr || null,
    };
  });

  const hasTransfers = transfers.length > 0;
  let totalReceivedMinorUnits = expected;
  let missingUtr = false;

  if (hasTransfers) {
    totalReceivedMinorUnits = transfers.reduce((sum, t) => sum + t.amountMinorUnits, 0);
    if (totalReceivedMinorUnits !== expected) {
      throw new ValidationError(
        `Total transfer amount (${formatRupees(totalReceivedMinorUnits)}) must match the required registration fee (${formatRupees(expected)}).`
      );
    }
    missingUtr = transfers.some((t) => !t.utr);
  } else {
    missingUtr = !submittedUtr;
  }

  const usedManualOverride = manualOverride || missingUtr;

  if (missingUtr && !manualOverride) {
    throw new ValidationError(
      hasTransfers
        ? 'One or more transfers are missing a UTR. Enter a UTR for every transfer or tick "UTR Not Found – Approve Manually at My Own Risk."'
        : 'UTR number is missing. Tick "UTR Not Found – Approve Manually at My Own Risk." and confirm responsibility to approve manually.'
    );
  }

  if (usedManualOverride) {
    if (!confirmedRisk) {
      throw new ValidationError(
        "Explicit responsibility confirmation is required before manually approving a payment without a verified UTR."
      );
    }
    if (manualReason.length < MIN_MANUAL_REASON_LENGTH) {
      throw new ValidationError(
        `Please enter a reason for manual approval (at least ${MIN_MANUAL_REASON_LENGTH} characters).`
      );
    }
    if (manualReason.length > MAX_MANUAL_REASON_LENGTH) {
      throw new ValidationError(
        `Manual approval reason must be under ${MAX_MANUAL_REASON_LENGTH} characters.`
      );
    }
  }

  const approvalMode: PaymentApprovalMode = usedManualOverride
    ? "MANUAL_NO_UTR"
    : hasTransfers
      ? "MULTI_TRANSFER"
      : "STANDARD_UTR";

  const approvalStatusLabel = usedManualOverride
    ? MANUAL_APPROVAL_STATUS_LABEL
    : hasTransfers
      ? MULTI_TRANSFER_APPROVAL_STATUS_LABEL
      : STANDARD_APPROVAL_STATUS_LABEL;

  const reviewNote = usedManualOverride ? manualReason : baseNote;

  return {
    approvalMode,
    approvalStatusLabel,
    usedManualOverride,
    manualOverrideReason: usedManualOverride ? manualReason : "",
    transfers,
    totalReceivedMinorUnits,
    reviewNote,
  };
}
