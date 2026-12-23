import { describe, expect, it } from "vitest";
import {
  MANUAL_APPROVAL_STATUS_LABEL,
  MULTI_TRANSFER_APPROVAL_STATUS_LABEL,
  STANDARD_APPROVAL_STATUS_LABEL,
  validatePaymentApproval,
} from "./paymentApprovalLogic";
import { approvePayment } from "./paymentService";
import { canDecidePayment, canManuallyApprovePayment } from "./registrationStateMachine";
import { ForbiddenError, ValidationError } from "@/server/http/errors";

describe("validatePaymentApproval — normal UTR, manual no-UTR override, and multiple bank transfers", () => {
  const FEE = 150_000; // ₹1,500.00 in paise

  it("preserves normal UTR-based approval unchanged", () => {
    const res = validatePaymentApproval({
      expectedAmountMinorUnits: FEE,
      submittedUtr: "UTR412345678901",
    });
    expect(res.approvalMode).toBe("STANDARD_UTR");
    expect(res.approvalStatusLabel).toBe(STANDARD_APPROVAL_STATUS_LABEL);
    expect(res.usedManualOverride).toBe(false);
    expect(res.totalReceivedMinorUnits).toBe(FEE);
    expect(res.transfers).toEqual([]);
  });

  it("blocks approval when UTR is missing and manual override is not enabled", () => {
    expect(() =>
      validatePaymentApproval({
        expectedAmountMinorUnits: FEE,
        submittedUtr: null,
      })
    ).toThrow(ValidationError);

    expect(() =>
      validatePaymentApproval({
        expectedAmountMinorUnits: FEE,
        submittedUtr: "   ",
      })
    ).toThrow(ValidationError);
  });

  it("blocks manual approval if checkbox is ticked without explicit responsibility confirmation", () => {
    expect(() =>
      validatePaymentApproval({
        expectedAmountMinorUnits: FEE,
        submittedUtr: null,
        options: {
          manualOverrideNoUtr: true,
          confirmManualRisk: false,
          manualOverrideReason: "Verified in bank statement",
        },
      })
    ).toThrow(/Explicit responsibility confirmation/i);
  });

  it("blocks manual approval if reason is missing or too short", () => {
    expect(() =>
      validatePaymentApproval({
        expectedAmountMinorUnits: FEE,
        submittedUtr: null,
        options: {
          manualOverrideNoUtr: true,
          confirmManualRisk: true,
          manualOverrideReason: "ok",
        },
      })
    ).toThrow(/reason for manual approval/i);
  });

  it("allows manual approval without UTR when checkbox, explicit confirmation, and reason are all provided", () => {
    const res = validatePaymentApproval({
      expectedAmountMinorUnits: FEE,
      submittedUtr: null,
      options: {
        manualOverrideNoUtr: true,
        confirmManualRisk: true,
        manualOverrideReason: "Confirmed ₹1,500 IMPS credit in HDFC bank statement on 23 Dec.",
      },
    });
    expect(res.approvalMode).toBe("MANUAL_NO_UTR");
    expect(res.approvalStatusLabel).toBe(MANUAL_APPROVAL_STATUS_LABEL);
    expect(res.usedManualOverride).toBe(true);
    expect(res.manualOverrideReason).toBe("Confirmed ₹1,500 IMPS credit in HDFC bank statement on 23 Dec.");
    expect(res.reviewNote).toBe(res.manualOverrideReason);
  });

  it("allows multiple bank transfers when total received matches required fee and all transfers have valid UTRs", () => {
    const res = validatePaymentApproval({
      expectedAmountMinorUnits: FEE,
      submittedUtr: null,
      options: {
        transfers: [
          { amountMinorUnits: 100_000, utr: "UTR100001" },
          { amountMinorUnits: 50_000, utr: "UTR100002" },
        ],
      },
    });
    expect(res.approvalMode).toBe("MULTI_TRANSFER");
    expect(res.approvalStatusLabel).toBe(MULTI_TRANSFER_APPROVAL_STATUS_LABEL);
    expect(res.usedManualOverride).toBe(false);
    expect(res.totalReceivedMinorUnits).toBe(FEE);
    expect(res.transfers).toEqual([
      { amountMinorUnits: 100_000, utr: "UTR100001" },
      { amountMinorUnits: 50_000, utr: "UTR100002" },
    ]);
  });

  it("rejects multiple bank transfers when total received is short or exceeds the required fee", () => {
    expect(() =>
      validatePaymentApproval({
        expectedAmountMinorUnits: FEE,
        submittedUtr: "UTR100001",
        options: {
          transfers: [
            { amountMinorUnits: 100_000, utr: "UTR100001" },
            { amountMinorUnits: 40_000, utr: "UTR100002" },
          ],
        },
      })
    ).toThrow(/must match the required registration fee/i);

    expect(() =>
      validatePaymentApproval({
        expectedAmountMinorUnits: FEE,
        submittedUtr: "UTR100001",
        options: {
          transfers: [
            { amountMinorUnits: 100_000, utr: "UTR100001" },
            { amountMinorUnits: 60_000, utr: "UTR100002" },
          ],
        },
      })
    ).toThrow(/must match the required registration fee/i);
  });

  it("rejects multiple bank transfers with invalid amounts or invalid UTR syntax", () => {
    expect(() =>
      validatePaymentApproval({
        expectedAmountMinorUnits: FEE,
        submittedUtr: null,
        options: {
          transfers: [{ amountMinorUnits: 0, utr: "UTR100001" }],
        },
      })
    ).toThrow(/valid positive amount/i);

    expect(() =>
      validatePaymentApproval({
        expectedAmountMinorUnits: FEE,
        submittedUtr: null,
        options: {
          transfers: [{ amountMinorUnits: FEE, utr: "bad!" }],
        },
      })
    ).toThrow(/6–30 alphanumeric/i);
  });

  it("requires manual override workflow when any partial transfer is missing a UTR", () => {
    expect(() =>
      validatePaymentApproval({
        expectedAmountMinorUnits: FEE,
        submittedUtr: "UTR100001",
        options: {
          transfers: [
            { amountMinorUnits: 100_000, utr: "UTR100001" },
            { amountMinorUnits: 50_000, utr: "" },
          ],
        },
      })
    ).toThrow(/missing a UTR/i);

    const approved = validatePaymentApproval({
      expectedAmountMinorUnits: FEE,
      submittedUtr: "UTR100001",
      options: {
        transfers: [
          { amountMinorUnits: 100_000, utr: "UTR100001" },
          { amountMinorUnits: 50_000, utr: "" },
        ],
        manualOverrideNoUtr: true,
        confirmManualRisk: true,
        manualOverrideReason: "Second transfer of ₹500 confirmed in bank passbook without UTR.",
      },
    });
    expect(approved.approvalMode).toBe("MANUAL_NO_UTR");
    expect(approved.approvalStatusLabel).toBe(MANUAL_APPROVAL_STATUS_LABEL);
    expect(approved.usedManualOverride).toBe(true);
    expect(approved.totalReceivedMinorUnits).toBe(FEE);
    expect(approved.transfers).toEqual([
      { amountMinorUnits: 100_000, utr: "UTR100001" },
      { amountMinorUnits: 50_000, utr: null },
    ]);
  });

  it("allows manual approval from AWAITING_SUBMISSION while keeping standard decision strictly PENDING_REVIEW", () => {
    expect(canDecidePayment("PENDING_REVIEW")).toBe(true);
    expect(canDecidePayment("AWAITING_SUBMISSION")).toBe(false);
    expect(canManuallyApprovePayment("PENDING_REVIEW")).toBe(true);
    expect(canManuallyApprovePayment("AWAITING_SUBMISSION")).toBe(true);
    expect(canManuallyApprovePayment("APPROVED")).toBe(false);
    expect(canManuallyApprovePayment("REJECTED")).toBe(false);
  });

  it("blocks non-admin actors from invoking approvePayment", async () => {
    await expect(
      approvePayment(
        { userId: "507f1f77bcf86cd799439011", role: "GRAPPLER" },
        "507f1f77bcf86cd799439012",
        {
          manualOverrideNoUtr: true,
          confirmManualRisk: true,
          manualOverrideReason: "Unauthorized attempt",
        }
      )
    ).rejects.toThrow(ForbiddenError);
  });
});
