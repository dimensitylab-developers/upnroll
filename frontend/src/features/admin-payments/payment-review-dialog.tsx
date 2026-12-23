"use client";

import { useActionState, useMemo, useState } from "react";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { approvePaymentAction, rejectPaymentAction, type AdminPaymentActionState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const initialState: AdminPaymentActionState = {};

type TransferDraft = {
  id: number;
  amountMajor: string;
  utr: string;
};

function formatCurrency(minorUnits: number, currency: string) {
  return (minorUnits / 100).toLocaleString("en-IN", {
    style: "currency",
    currency: currency || "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function parseMajorToMinor(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

export function PaymentReviewDialog({
  paymentId,
  fighterLabel,
  utr,
  expectedAmountMinorUnits,
  currency = "INR",
  status = "PENDING_REVIEW",
  duplicateUtr,
  hasScreenshot,
}: {
  paymentId: string;
  fighterLabel: string;
  utr: string | null;
  expectedAmountMinorUnits: number;
  currency?: string;
  status?: "AWAITING_SUBMISSION" | "PENDING_REVIEW";
  duplicateUtr: boolean;
  hasScreenshot: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [approveState, approveAction, approvePending] = useActionState(approvePaymentAction, initialState);
  const [rejectState, rejectAction, rejectPending] = useActionState(rejectPaymentAction, initialState);

  const hasSubmittedUtr = Boolean(utr?.trim());
  const [manualOverrideNoUtr, setManualOverrideNoUtr] = useState(false);
  const [confirmManualRisk, setConfirmManualRisk] = useState(false);
  const [manualOverrideReason, setManualOverrideReason] = useState("");

  const [useMultipleTransfers, setUseMultipleTransfers] = useState(false);
  const [transfers, setTransfers] = useState<TransferDraft[]>([
    { id: 1, amountMajor: "", utr: utr?.trim() ?? "" },
    { id: 2, amountMajor: "", utr: "" },
  ]);

  const dialogOpen = open && !approveState.success && !rejectState.success;

  const parsedTransfers = useMemo(
    () =>
      transfers.map((t) => ({
        amountMinorUnits: parseMajorToMinor(t.amountMajor),
        utr: t.utr.trim() || null,
      })),
    [transfers]
  );

  const totalReceivedMinorUnits = useMemo(
    () => parsedTransfers.reduce((sum, t) => sum + t.amountMinorUnits, 0),
    [parsedTransfers]
  );

  const transferDiffMinorUnits = expectedAmountMinorUnits - totalReceivedMinorUnits;
  const allTransfersHavePositiveAmount =
    parsedTransfers.length > 0 && parsedTransfers.every((t) => t.amountMinorUnits > 0);
  const transfersTotalMatches = allTransfersHavePositiveAmount && transferDiffMinorUnits === 0;
  const anyTransferMissingUtr = useMultipleTransfers && parsedTransfers.some((t) => !t.utr);

  const needsManualOverride = manualOverrideNoUtr || (!useMultipleTransfers && !hasSubmittedUtr) || anyTransferMissingUtr;
  const manualOverrideReady =
    manualOverrideNoUtr && confirmManualRisk && manualOverrideReason.trim().length >= 5;

  const canSubmitApproval = (() => {
    if (approvePending || rejectPending) return false;
    if (useMultipleTransfers && !transfersTotalMatches) return false;
    if (needsManualOverride) return manualOverrideReady;
    return true;
  })();

  const transfersJson = useMultipleTransfers ? JSON.stringify(parsedTransfers) : "";

  function handleAddTransfer() {
    setTransfers((prev) => {
      const nextId = prev.reduce((max, row) => Math.max(max, row.id), 0) + 1;
      return [...prev, { id: nextId, amountMajor: "", utr: "" }];
    });
  }

  function handleRemoveTransfer(id: number) {
    setTransfers((prev) => (prev.length > 1 ? prev.filter((row) => row.id !== id) : prev));
  }

  function handleUpdateTransfer(id: number, field: "amountMajor" | "utr", value: string) {
    setTransfers((prev) => prev.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }

  return (
    <Dialog open={dialogOpen} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          {status === "AWAITING_SUBMISSION" ? "Manual approve" : "Review"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Review payment — {fighterLabel}</DialogTitle>
          <DialogDescription>
            Required fee: <strong>{formatCurrency(expectedAmountMinorUnits, currency)}</strong> · Submitted UTR:{" "}
            <strong className="font-mono">{hasSubmittedUtr ? utr : "Not detected / missing"}</strong>.
            {status === "AWAITING_SUBMISSION" &&
              " This participant has not submitted a UTR yet — use Manual Approval or Multiple Bank Transfers below once you verify funds in your bank statement."}
            {duplicateUtr && " This UTR also appears on another submission — verify carefully."}
          </DialogDescription>
        </DialogHeader>

        {hasScreenshot ? (
          <div className="overflow-hidden border-2 border-black bg-white">
            {/* Private admin-only proof; served by authenticated screenshot route. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/api/v1/admin/payments/${paymentId}/screenshot`}
              alt={`Payment screenshot for ${fighterLabel}`}
              className="mx-auto max-h-[45vh] w-full object-contain"
            />
          </div>
        ) : (
          <div className="flex h-28 items-center justify-center border border-dashed border-black/20 text-xs text-muted-foreground">
            No screenshot on file
          </div>
        )}

        <form action={approveAction} className="space-y-4 border-t border-black/15 pt-4">
          <input type="hidden" name="paymentId" value={paymentId} />
          <input type="hidden" name="manualOverrideNoUtr" value={manualOverrideNoUtr ? "yes" : "no"} />
          <input type="hidden" name="confirmManualRisk" value={confirmManualRisk ? "yes" : "no"} />
          <input type="hidden" name="transfersJson" value={transfersJson} />

          {/* Partial / Multiple Bank Transfers */}
          <div className="space-y-3 border-2 border-black/20 bg-muted/20 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold uppercase tracking-wider">
              <input
                type="checkbox"
                checked={useMultipleTransfers}
                onChange={(e) => setUseMultipleTransfers(e.target.checked)}
                className="h-4 w-4 accent-black"
              />
              <span>Partial / Multiple Bank Transfers</span>
            </label>

            {useMultipleTransfers ? (
              <div className="space-y-2.5">
                <p className="text-xs text-muted-foreground">
                  Enter each bank/UPI transfer received for this participant. Approval unlocks once total received
                  matches <strong>{formatCurrency(expectedAmountMinorUnits, currency)}</strong>.
                </p>

                <div className="space-y-2">
                  {transfers.map((row, idx) => (
                    <div key={row.id} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder={`Transfer #${idx + 1} amount (${currency})`}
                        value={row.amountMajor}
                        onChange={(e) => handleUpdateTransfer(row.id, "amountMajor", e.target.value)}
                        className="border-2 border-black bg-white text-xs"
                        aria-label={`Transfer ${idx + 1} amount`}
                      />
                      <Input
                        type="text"
                        placeholder="UTR / Reference (optional if unavailable)"
                        value={row.utr}
                        onChange={(e) => handleUpdateTransfer(row.id, "utr", e.target.value)}
                        className="border-2 border-black bg-white font-mono text-xs"
                        aria-label={`Transfer ${idx + 1} UTR`}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => handleRemoveTransfer(row.id)}
                        disabled={transfers.length <= 1}
                        aria-label={`Remove transfer ${idx + 1}`}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button type="button" size="sm" variant="outline" onClick={handleAddTransfer}>
                    <Plus className="mr-1 size-3.5" />
                    Add transfer
                  </Button>
                  <div className="text-xs font-medium">
                    Received: <strong>{formatCurrency(totalReceivedMinorUnits, currency)}</strong> /{" "}
                    {formatCurrency(expectedAmountMinorUnits, currency)}{" "}
                    {transfersTotalMatches ? (
                      <span className="ml-1 font-semibold text-emerald-700">· Exact match</span>
                    ) : transferDiffMinorUnits > 0 ? (
                      <span className="ml-1 font-semibold text-brand-red">
                        · Short by {formatCurrency(transferDiffMinorUnits, currency)}
                      </span>
                    ) : (
                      <span className="ml-1 font-semibold text-brand-red">
                        · Over by {formatCurrency(Math.abs(transferDiffMinorUnits), currency)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {/* UTR Not Found – Manual Approval Option */}
          <div className="space-y-3 border-2 border-black bg-amber-50/70 p-3.5">
            <label className="flex cursor-pointer items-start gap-2.5 text-sm font-semibold">
              <input
                type="checkbox"
                checked={manualOverrideNoUtr}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setManualOverrideNoUtr(checked);
                  if (!checked) setConfirmManualRisk(false);
                }}
                className="mt-0.5 h-4 w-4 accent-[#c8102e]"
              />
              <span>UTR Not Found – Approve Manually at My Own Risk.</span>
            </label>

            {(!hasSubmittedUtr && !useMultipleTransfers && !manualOverrideNoUtr) ||
            (anyTransferMissingUtr && !manualOverrideNoUtr) ? (
              <p className="text-xs font-medium text-brand-red">
                {anyTransferMissingUtr
                  ? 'One or more transfers do not have a UTR. Enter every UTR or tick "UTR Not Found – Approve Manually at My Own Risk." to proceed.'
                  : 'No UTR is recorded on this submission. Tick "UTR Not Found – Approve Manually at My Own Risk." above to approve manually.'}
              </p>
            ) : null}

            {manualOverrideNoUtr ? (
              <div className="space-y-3 border-2 border-brand-red bg-white p-3">
                <div className="flex items-start gap-2 text-xs leading-relaxed text-brand-red">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  <p>
                    <strong>Accountability warning:</strong> You are approving this registration without a verified UTR
                    number. By proceeding, you accept full responsibility for confirming receipt of funds independently.
                    Your admin name/ID, approval timestamp, and reason will be permanently recorded as{" "}
                    <strong>&ldquo;Manually Approved – UTR Not Available&rdquo;</strong> in the payment history and audit
                    log.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor={`manual-reason-${paymentId}`}
                    className="mb-1 block text-xs font-semibold uppercase tracking-wider"
                  >
                    Reason for manual approval (required)
                  </label>
                  <Textarea
                    id={`manual-reason-${paymentId}`}
                    name="manualOverrideReason"
                    value={manualOverrideReason}
                    onChange={(e) => setManualOverrideReason(e.target.value)}
                    placeholder="e.g. Verified ₹1,500 credit directly in bank statement (UPI app did not display UTR)."
                    required={manualOverrideNoUtr}
                    minLength={5}
                    maxLength={500}
                    className="border-2 border-black bg-white text-xs"
                  />
                </div>

                <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-foreground">
                  <input
                    type="checkbox"
                    checked={confirmManualRisk}
                    onChange={(e) => setConfirmManualRisk(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#c8102e]"
                  />
                  <span>
                    I explicitly confirm that I have verified this payment and accept responsibility for approving it
                    without a verified UTR.
                  </span>
                </label>
              </div>
            ) : null}
          </div>

          {approveState.error && (
            <p className="border-2 border-brand-red bg-brand-red/5 px-3 py-2 text-sm text-primary" role="alert">
              {approveState.error}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={!canSubmitApproval}>
            {approvePending
              ? "Approving…"
              : manualOverrideNoUtr
                ? "Confirm Manual Approval (UTR Not Available)"
                : useMultipleTransfers
                  ? "Approve Multiple Bank Transfers"
                  : "Approve"}
          </Button>
        </form>

        {status === "PENDING_REVIEW" ? (
          <form action={rejectAction} className="space-y-2 border-t border-black/15 pt-4">
            <input type="hidden" name="paymentId" value={paymentId} />
            <Textarea name="note" placeholder="Reason for rejection (required)" required />
            {rejectState.error && <p className="text-sm text-primary">{rejectState.error}</p>}
            <Button type="submit" variant="destructive" className="w-full" disabled={rejectPending || approvePending}>
              {rejectPending ? "Rejecting…" : "Reject"}
            </Button>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
