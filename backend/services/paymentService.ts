import "server-only";
import { randomBytes } from "node:crypto";
import { assertAdmin, assertFighter, type Actor } from "@/server/auth/actor";
import { connectDB } from "@/server/db/connect";
import { Registration, type RegistrationDoc } from "@/server/models/Registration";
import { Event } from "@/server/models/Event";
import { Division } from "@/server/models/Division";
import { PaymentSubmission, type PaymentSubmissionDoc } from "@/server/models/PaymentSubmission";
import { User } from "@/server/models/User";
import { FighterProfile } from "@/server/models/FighterProfile";
import { getStorageAdapter } from "@/server/storage/factory";
import { sendEmailBestEffort } from "@/server/email/safeSend";
import { greetingLine } from "@/server/email/greeting";
import { simpleEmail } from "@/server/email/templates/simple";
import { tournamentConfirmedEmail } from "@/server/email/templates/tournament-confirmed";
import { writeAuditLog } from "@/server/audit/log";
import { validateScreenshotMeta } from "@/features/payments/file-validation";
import {
  canSubmitPayment,
  canDecidePayment,
  canManuallyApprovePayment,
  isActiveRegistration,
  registrationStatusForPaymentDecision,
  registrationStatusForNewSubmission,
} from "./registrationStateMachine";
import { claimSeat, releaseSeat } from "./divisionOccupancy";
import { bindSession, sessionOpts, withTransaction } from "@/server/db/transaction";
import { flagDuplicateUtrs } from "./paymentQueue";
import {
  validatePaymentApproval,
  type ApprovePaymentOptions,
} from "./paymentApprovalLogic";
import { NotFoundError, ConflictError, ValidationError } from "@/server/http/errors";
import { requireObjectId } from "@/server/validation/objectId";

const EXT_BY_TYPE: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
};

export async function submitPayment(
  actor: Actor,
  registrationId: string,
  utr: string,
  file: { buffer: Buffer; size: number; type: string }
) {
  assertFighter(actor);
  requireObjectId(registrationId, "registration");
  await connectDB();

  const registration = await Registration.findById(registrationId);
  if (!registration || String(registration.userId) !== actor.userId) {
    throw new NotFoundError("Registration not found.");
  }
  if (!canSubmitPayment(registration.status as RegistrationDoc["status"])) {
    throw new ConflictError("A payment cannot be submitted for this registration in its current state.");
  }

  const fileCheck = validateScreenshotMeta(file);
  if (!fileCheck.valid) throw new ValidationError(fileCheck.message);
  const contentType = fileCheck.contentType;

  const [event, division, user] = await Promise.all([
    Event.findById(registration.eventId),
    Division.findById(registration.divisionId),
    User.findById(actor.userId).select("email"),
  ]);
  if (!event || !division || !user) throw new NotFoundError("Associated event, division, or user not found.");

  // Prefer registration fee snapshot so later fee edits cannot rewrite an open submission.
  const expectedAmountMinorUnits =
    registration.feeSnapshot?.amountMinorUnits ??
    division.feeMinorUnitsOverride ??
    event.paymentInstructions!.feeMinorUnits;

  const ext = EXT_BY_TYPE[contentType] ?? "";
  const label = `payment-screenshots/${registrationId}/${Date.now()}-${randomBytes(4).toString("hex")}${ext}`;
  const storedKey = await getStorageAdapter().put(label, file.buffer, contentType, {
    metadata: {
      purpose: "payment-screenshot",
      ownerUserId: actor.userId,
      registrationId,
    },
  });

  let submission;
  try {
    submission = await withTransaction(async (session) => {
      const current = await bindSession(Registration.findById(registrationId), session);
      if (!current || String(current.userId) !== actor.userId) throw new NotFoundError("Registration not found.");
      if (!canSubmitPayment(current.status as RegistrationDoc["status"])) {
        throw new ConflictError("A payment cannot be submitted for this registration in its current state.");
      }
      const wasActive = isActiveRegistration(current.status as RegistrationDoc["status"]);
      const [created] = await PaymentSubmission.create(
        [
          {
            registrationId: current._id,
            userId: actor.userId,
            eventId: event._id,
            expectedAmountMinorUnits,
            submittedUtr: utr,
            screenshotStorageKey: storedKey,
            submittedAt: new Date(),
            status: "PENDING_REVIEW",
          },
        ],
        { session }
      );
      const newRegStatus = registrationStatusForNewSubmission();
      if (!wasActive) await claimSeat(current.divisionId, session);
      current.status = newRegStatus;
      current.statusHistory.push({ status: newRegStatus, at: new Date() });
      await current.save(sessionOpts(session));
      await writeAuditLog(
        {
          actorId: actor.userId,
          action: "PAYMENT_SUBMITTED",
          targetType: "PaymentSubmission",
          targetId: String(created._id),
          after: { status: created.status, utr },
        },
        session
      );
      return created;
    });
  } catch (err) {
    await getStorageAdapter().delete(storedKey);
    throw err;
  }

  const received = simpleEmail({
    subject: "Payment submission received",
    badge: "PAYMENT RECEIVED",
    headline: "We got your submission.",
    greeting: greetingLine(user.email),
    paragraphs: [
      `We received your payment submission (reference ${utr}) for ${event.name}. An organizer will review it manually — this is not yet confirmation of payment.`,
    ],
    cta: { label: "Open grappler dashboard", href: "/grappler/dashboard" },
    preheader: `Payment submission received for ${event.name}.`,
  });
  await sendEmailBestEffort(
    { to: user.email, ...received },
    { kind: "payment_received", referenceId: String(submission._id) }
  );

  return submission;
}

async function decidePayment(
  actor: Actor,
  paymentId: string,
  decision: "APPROVED" | "REJECTED",
  note: string,
  approvalOptions?: ApprovePaymentOptions
) {
  assertAdmin(actor);
  requireObjectId(paymentId, "payment");
  await connectDB();

  const submission = await PaymentSubmission.findById(paymentId);
  if (!submission) throw new NotFoundError("Payment submission not found.");
  const currentStatus = submission.status as PaymentSubmissionDoc["status"];
  const canProceed =
    decision === "APPROVED" ? canManuallyApprovePayment(currentStatus) : canDecidePayment(currentStatus);
  if (!canProceed) {
    throw new ConflictError("This payment submission has already been reviewed.");
  }

  const validatedApproval =
    decision === "APPROVED"
      ? validatePaymentApproval({
          expectedAmountMinorUnits: submission.expectedAmountMinorUnits,
          submittedUtr: submission.submittedUtr,
          options: { ...approvalOptions, note: approvalOptions?.note ?? note },
        })
      : null;

  if (
    decision === "APPROVED" &&
    currentStatus === "AWAITING_SUBMISSION" &&
    validatedApproval &&
    !validatedApproval.usedManualOverride &&
    validatedApproval.transfers.length === 0
  ) {
    throw new ValidationError(
      'This payment is awaiting athlete submission. Use "UTR Not Found – Approve Manually at My Own Risk." or enter the verified bank transfer(s) to approve.'
    );
  }

  const [approvingUser, approvingProfile] =
    decision === "APPROVED"
      ? await Promise.all([
          User.findById(actor.userId).select("email displayName").lean(),
          FighterProfile.findOne({ userId: actor.userId }).select("displayName").lean(),
        ])
      : [null, null];

  const approvingAdminEmail = approvingUser?.email ?? "";
  const approvingAdminName =
    approvingProfile?.displayName?.trim() ||
    approvingUser?.displayName?.trim() ||
    approvingAdminEmail ||
    actor.userId;

  const beforeStatus = submission.status;
  const reviewedAt = new Date();
  const effectiveNote = validatedApproval ? validatedApproval.reviewNote : note;

  const updateFields: Record<string, unknown> = {
    status: decision,
    reviewerId: actor.userId,
    reviewedAt,
    reviewNote: effectiveNote,
  };

  if (validatedApproval) {
    updateFields.approvalMode = validatedApproval.approvalMode;
    updateFields.approvalStatusLabel = validatedApproval.approvalStatusLabel;
    updateFields.totalReceivedMinorUnits = validatedApproval.totalReceivedMinorUnits;
    updateFields.transfers = validatedApproval.transfers.map((t) => ({
      amountMinorUnits: t.amountMinorUnits,
      utr: t.utr,
      recordedAt: reviewedAt,
    }));
    if (validatedApproval.usedManualOverride) {
      updateFields.manualOverride = {
        enabled: true,
        confirmedResponsibility: true,
        reason: validatedApproval.manualOverrideReason,
        approvedById: actor.userId,
        approvedByName: approvingAdminName,
        approvedByEmail: approvingAdminEmail,
        approvedAt: reviewedAt,
      };
    } else {
      updateFields.manualOverride = null;
    }
  }

  const updated = await withTransaction(async (session) => {
    const allowedStatuses: PaymentSubmissionDoc["status"][] =
      decision === "APPROVED" ? ["PENDING_REVIEW", "AWAITING_SUBMISSION"] : ["PENDING_REVIEW"];
    const decided = await PaymentSubmission.findOneAndUpdate(
      { _id: paymentId, status: { $in: allowedStatuses } },
      updateFields,
      { returnDocument: "after", session }
    );
    if (!decided) throw new ConflictError("This payment submission has already been reviewed.");

    const registration = await bindSession(Registration.findById(decided.registrationId), session);
    if (registration) {
      const previous = registration.status as RegistrationDoc["status"];
      const newStatus = registrationStatusForPaymentDecision(decision);
      const wasActive = isActiveRegistration(previous);
      const nowActive = isActiveRegistration(newStatus);
      if (wasActive && !nowActive) await releaseSeat(registration.divisionId, session);
      if (!wasActive && nowActive) await claimSeat(registration.divisionId, session);
      registration.status = newStatus;
      registration.statusHistory.push({ status: newStatus, at: reviewedAt });
      await registration.save(sessionOpts(session));
    }

    const auditAction =
      decision === "REJECTED"
        ? "PAYMENT_REJECTED"
        : validatedApproval?.usedManualOverride
          ? "PAYMENT_APPROVED_MANUAL_NO_UTR"
          : "PAYMENT_APPROVED";

    await writeAuditLog(
      {
        actorId: actor.userId,
        action: auditAction,
        targetType: "PaymentSubmission",
        targetId: String(decided._id),
        before: { status: beforeStatus, submittedUtr: submission.submittedUtr ?? null },
        after: {
          status: decided.status,
          note: effectiveNote,
          ...(validatedApproval
            ? {
                approvalMode: validatedApproval.approvalMode,
                approvalStatusLabel: validatedApproval.approvalStatusLabel,
                manualOverride: validatedApproval.usedManualOverride,
                manualOverrideReason: validatedApproval.manualOverrideReason || undefined,
                approvedById: actor.userId,
                approvedByName: approvingAdminName,
                approvedByEmail: approvingAdminEmail,
                approvedAt: reviewedAt.toISOString(),
                expectedAmountMinorUnits: submission.expectedAmountMinorUnits,
                totalReceivedMinorUnits: validatedApproval.totalReceivedMinorUnits,
                transferCount: validatedApproval.transfers.length,
                transfers: validatedApproval.transfers,
              }
            : {}),
        },
      },
      session
    );
    return decided;
  });

  await notifyFighterOfPaymentDecision(updated, decision, effectiveNote);

  return updated;
}

async function notifyFighterOfPaymentDecision(
  submission: PaymentSubmissionDoc,
  decision: "APPROVED" | "REJECTED",
  note: string
) {
  const registration = await Registration.findById(submission.registrationId).select("divisionId").lean();
  const [user, profile, event, division] = await Promise.all([
    User.findById(submission.userId).select("email").lean(),
    FighterProfile.findOne({ userId: submission.userId }).select("displayName").lean(),
    Event.findById(submission.eventId).select("name").lean(),
    registration?.divisionId
      ? Division.findById(registration.divisionId).select("name").lean()
      : Promise.resolve(null),
  ]);
  if (!user?.email) return;

  const name = profile?.displayName?.trim() || user.email;
  const eventName = event?.name ?? "your event";
  const divisionName = division?.name ?? "your division";
  const card = `${eventName} — ${divisionName}`;

  const transferUtrs = (submission.transfers ?? [])
    .map((t) => (t.utr ?? "").trim())
    .filter(Boolean);
  const reference =
    transferUtrs.length > 0
      ? transferUtrs.join(", ")
      : submission.submittedUtr?.trim() ||
        (submission.approvalMode === "MANUAL_NO_UTR" ? "Manually Verified" : "—");

  const message =
    decision === "APPROVED"
      ? tournamentConfirmedEmail({
          name,
          eventName,
          division: divisionName,
          reference,
        })
      : simpleEmail({
          subject: "Payment rejected — action needed",
          badge: "PAYMENT REJECTED",
          headline: "Action needed on your payment.",
          greeting: greetingLine(name),
          paragraphs: [
            `Your payment for ${card} was not approved.`,
            `Reason: ${note.trim() || "No reason provided."}`,
            "You can resubmit payment from your fighter dashboard.",
          ],
          cta: { label: "Open grappler dashboard", href: "/grappler/dashboard" },
          preheader: `Payment for ${eventName} was not approved.`,
        });

  await sendEmailBestEffort(
    { to: user.email, ...message },
    { kind: `payment_${decision.toLowerCase()}`, referenceId: String(submission.registrationId) }
  );
}

export async function approvePayment(
  actor: Actor,
  paymentId: string,
  noteOrOptions: string | ApprovePaymentOptions = ""
) {
  const options: ApprovePaymentOptions =
    typeof noteOrOptions === "string" ? { note: noteOrOptions } : noteOrOptions;
  return decidePayment(actor, paymentId, "APPROVED", options.note ?? "", options);
}

export async function rejectPayment(actor: Actor, paymentId: string, note: string) {
  if (!note.trim()) throw new ValidationError("A rejection reason is required.");
  return decidePayment(actor, paymentId, "REJECTED", note);
}

const PAYMENT_QUEUE_LIMIT = 200;

export async function countPaymentsByStatus(
  actor: Actor,
  status: PaymentSubmissionDoc["status"]
) {
  assertAdmin(actor);
  await connectDB();
  return PaymentSubmission.countDocuments({ status });
}

export type PaymentQueueFilters = {
  status?: PaymentSubmissionDoc["status"];
  eventId?: string;
  q?: string;
  from?: string;
  to?: string;
  limit?: number;
};

function normalizePaymentQueueFilters(
  filterStatusOrFilters?: PaymentSubmissionDoc["status"] | PaymentQueueFilters
): PaymentQueueFilters {
  if (filterStatusOrFilters == null) return {};
  if (typeof filterStatusOrFilters === "string") return { status: filterStatusOrFilters };
  return filterStatusOrFilters;
}

function parseDayBound(value: string | undefined, endOfDay: boolean): Date | undefined {
  if (!value?.trim()) return undefined;
  const raw = value.trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? `${raw}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`
    : raw;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export async function listPaymentQueue(
  actor: Actor,
  filterStatusOrFilters?: PaymentSubmissionDoc["status"] | PaymentQueueFilters
) {
  assertAdmin(actor);
  await connectDB();

  const filters = normalizePaymentQueueFilters(filterStatusOrFilters);
  const query: Record<string, unknown> = {};

  if (filters.status) query.status = filters.status;
  if (filters.eventId) {
    query.eventId = requireObjectId(filters.eventId, "event");
  }

  const from = parseDayBound(filters.from, false);
  const to = parseDayBound(filters.to, true);
  if (from || to) {
    const createdAt: Record<string, Date> = {};
    if (from) createdAt.$gte = from;
    if (to) createdAt.$lte = to;
    query.createdAt = createdAt;
  }

  const needle = filters.q?.trim();
  if (needle) {
    const re = { $regex: needle, $options: "i" };
    const [emailMatches, nameMatches] = await Promise.all([
      User.find({ email: re }).select("_id").limit(100).lean(),
      FighterProfile.find({ displayName: re }).select("userId").limit(100).lean(),
    ]);
    const matchedUserIds = [
      ...new Set([
        ...emailMatches.map((u) => String(u._id)),
        ...nameMatches.map((p) => String(p.userId)),
      ]),
    ].map((id) => requireObjectId(id, "user"));
    query.$or = [
      { submittedUtr: re },
      { "transfers.utr": re },
      ...(matchedUserIds.length > 0 ? [{ userId: { $in: matchedUserIds } }] : []),
    ];
  }

  const limit = Math.min(Math.max(filters.limit ?? PAYMENT_QUEUE_LIMIT, 1), PAYMENT_QUEUE_LIMIT);
  const rows = await PaymentSubmission.find(query).sort({ createdAt: -1 }).limit(limit).lean();
  const userIds = [...new Set(rows.map((s) => String(s.userId)))];
  const reviewerIds = [...new Set(rows.map((s) => (s.reviewerId ? String(s.reviewerId) : "")).filter(Boolean))];
  const allUserIds = [...new Set([...userIds, ...reviewerIds])];
  const eventIds = [...new Set(rows.map((s) => String(s.eventId)))];
  const [users, events, profiles] = await Promise.all([
    User.find({ _id: { $in: allUserIds } }).select("email displayName").lean(),
    Event.find({ _id: { $in: eventIds } }).select("name paymentInstructions.currency").lean(),
    FighterProfile.find({ userId: { $in: allUserIds } }).select("userId displayName").lean(),
  ]);
  const nameByUserId = new Map(profiles.map((p) => [String(p.userId), p.displayName?.trim() || ""]));
  const userById = new Map(
    users.map((u) => [
      String(u._id),
      {
        id: String(u._id),
        email: u.email,
        displayName: nameByUserId.get(String(u._id)) || u.displayName?.trim() || "",
      },
    ])
  );
  const eventById = new Map(
    events.map((e) => [
      String(e._id),
      { name: e.name, paymentInstructions: { currency: e.paymentInstructions?.currency ?? "INR" } },
    ])
  );

  const withDuplicates = flagDuplicateUtrs(
    rows.map((s) => ({ ...s, id: String(s._id), submittedUtr: s.submittedUtr ?? null }))
  );

  return withDuplicates.map((s) => ({
    ...s,
    user: userById.get(String(s.userId)) ?? null,
    reviewer: s.reviewerId ? (userById.get(String(s.reviewerId)) ?? null) : null,
    event: eventById.get(String(s.eventId)) ?? null,
  }));
}

export async function getPaymentScreenshot(actor: Actor, paymentId: string) {
  assertAdmin(actor);
  requireObjectId(paymentId, "payment");
  await connectDB();
  const submission = await PaymentSubmission.findById(paymentId).lean();
  if (!submission || !submission.screenshotStorageKey) {
    throw new NotFoundError("No screenshot available for this payment submission.");
  }
  // Prefer streaming for route delivery; keep get() for callers that need a capped buffer.
  return getStorageAdapter().get(submission.screenshotStorageKey);
}

/** Authorized stream open for admin screenshot route handlers (no full-file buffer). */
export async function openPaymentScreenshot(actor: Actor, paymentId: string) {
  assertAdmin(actor);
  requireObjectId(paymentId, "payment");
  await connectDB();
  const submission = await PaymentSubmission.findById(paymentId).lean();
  if (!submission || !submission.screenshotStorageKey) {
    throw new NotFoundError("No screenshot available for this payment submission.");
  }
  return getStorageAdapter().open(submission.screenshotStorageKey);
}
