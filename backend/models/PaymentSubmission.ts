import { Schema, model, models, type InferSchemaType, type Model } from "mongoose";

export const PAYMENT_SUBMISSION_STATUSES = [
  "AWAITING_SUBMISSION",
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
] as const;
export type PaymentSubmissionStatus = (typeof PAYMENT_SUBMISSION_STATUSES)[number];

export const PAYMENT_APPROVAL_MODES = [
  "STANDARD_UTR",
  "MANUAL_NO_UTR",
  "MULTI_TRANSFER",
] as const;
export type PaymentApprovalMode = (typeof PAYMENT_APPROVAL_MODES)[number];

const bankTransferSchema = new Schema(
  {
    amountMinorUnits: { type: Number, required: true, min: 1 },
    utr: { type: String, default: null, trim: true },
    recordedAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

const manualOverrideSchema = new Schema(
  {
    enabled: { type: Boolean, default: false },
    confirmedResponsibility: { type: Boolean, default: false },
    reason: { type: String, default: "", trim: true },
    approvedById: { type: Schema.Types.ObjectId, ref: "User", default: null },
    approvedByName: { type: String, default: "", trim: true },
    approvedByEmail: { type: String, default: "", trim: true },
    approvedAt: { type: Date, default: null },
  },
  { _id: false }
);

const paymentSubmissionSchema = new Schema(
  {
    registrationId: { type: Schema.Types.ObjectId, ref: "Registration", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    eventId: { type: Schema.Types.ObjectId, ref: "Event", required: true },
    // Server-derived at creation time from Division/Event — never trust client input (Part E).
    expectedAmountMinorUnits: { type: Number, required: true, min: 0 },
    submittedUtr: { type: String, default: null, index: true },
    screenshotStorageKey: { type: String, default: null },
    submittedAt: { type: Date, default: null },
    status: { type: String, enum: PAYMENT_SUBMISSION_STATUSES, required: true, default: "AWAITING_SUBMISSION" },
    reviewerId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: "" },
    approvalMode: { type: String, enum: PAYMENT_APPROVAL_MODES, default: null },
    approvalStatusLabel: { type: String, default: "", trim: true },
    manualOverride: { type: manualOverrideSchema, default: null },
    transfers: { type: [bankTransferSchema], default: [] },
    totalReceivedMinorUnits: { type: Number, default: null, min: 0 },
  },
  { timestamps: true }
);

// Admin payment queue: filter by status and sort newest-first without a collection scan.
paymentSubmissionSchema.index({ status: 1, createdAt: -1 });
paymentSubmissionSchema.index({ "transfers.utr": 1 }, { sparse: true });

export type PaymentSubmissionDoc = InferSchemaType<typeof paymentSubmissionSchema>;

export const PaymentSubmission: Model<PaymentSubmissionDoc> =
  models.PaymentSubmission ?? model<PaymentSubmissionDoc>("PaymentSubmission", paymentSubmissionSchema);
