import { notFound } from "next/navigation";
import { actorFromSession, getSession } from "@/server/auth/session";
import { NotFoundError } from "@/server/http/errors";
import { getRegistrationForFighter } from "@/server/services/registrationService";
import { canSubmitPayment } from "@/server/services/registrationStateMachine";
import { PaymentForm } from "@/features/payments/payment-form";
import { PaymentCouponField } from "@/features/payments/payment-coupon-field";
import { WhatsAppCommunityInvite } from "@/features/payments/whatsapp-community-invite";
import { QrCode } from "lucide-react";
import { PageBackLink } from "@/components/layout/page-back-link";

/** Session/DB-bound route  allow blocking navigation under Cache Components. */
export const instant = false;

export default async function RegistrationPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) notFound();

  let data: Awaited<ReturnType<typeof getRegistrationForFighter>>;
  try {
    data = await getRegistrationForFighter(actorFromSession(session), id);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }

  const { registration, event, division, latestSubmission, feeView } = data;
  const eventId = event ? String(event._id) : "";
  const hasQr = Boolean(feeView.qrImageKey);
  const fee = feeView.amountMinorUnits;
  const currency = feeView.currency;
  const qrSrc =
    hasQr && eventId
      ? feeView.paymentOptionId
        ? `/api/v1/grappler/events/${eventId}/payment-qr?registrationId=${id}&paymentOptionId=${feeView.paymentOptionId}`
        : `/api/v1/grappler/events/${eventId}/payment-qr?registrationId=${id}`
      : "";

  return (
    <div className="mx-auto max-w-xl">
      <PageBackLink href="/grappler/registrations" label="Back to registrations" />
      <div className="manga-panel p-5 sm:p-8">
        <div className="mb-4">
          <p className="break-words font-semibold">
            {event?.name}  {division?.name}
          </p>
          {fee > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">
              Entry fee {(fee / 100).toLocaleString("en-IN", { style: "currency", currency })}
              {feeView.paymentOptionLabel ? ` · ${feeView.paymentOptionLabel}` : ""}
              {feeView.couponCode ? ` · coupon ${feeView.couponCode}` : ""}
            </p>
          )}
        </div>

        <p className="mb-4 text-sm text-muted-foreground">
          Registration status:{" "}
          <span className="font-medium text-foreground">{registration.status.replaceAll("_", " ")}</span>
        </p>

        {registration.status === "AWAITING_PAYMENT" ||
        (registration.status === "REJECTED" && canSubmitPayment(registration.status)) ? (
          <>
            {registration.status === "REJECTED" && latestSubmission?.reviewNote && (
              <p className="mb-4 text-sm text-primary" role="alert">
                Previous submission rejected: {latestSubmission.reviewNote}
              </p>
            )}
            {eventId && (
              <PaymentCouponField
                eventId={eventId}
                registrationId={String(registration._id)}
                appliedCouponCode={feeView.couponCode}
              />
            )}
            <div className="mx-auto mb-4 w-full max-w-[22rem] rounded-md border-2 border-black bg-white p-2 shadow-[4px_4px_0_0_#000] sm:max-w-md sm:p-3">
              {hasQr && qrSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrSrc}
                  alt="Payment QR code"
                  className="h-auto w-full object-contain"
                />
              ) : (
                <div className="flex aspect-square items-center justify-center">
                  <QrCode className="size-20 text-muted-foreground sm:size-24" />
                </div>
              )}
            </div>
            <p className="mb-6 text-center text-xs text-muted-foreground">
              {hasQr
                ? "Follow the UPI / QR instructions, pay the entry fee, then submit your UTR and screenshot below."
                : "Organizers have not uploaded a payment QR yet. You can still submit a UTR once you have paid by the house UPI instructions."}
            </p>
            <PaymentForm registrationId={String(registration._id)} />
          </>
        ) : registration.status === "PENDING_VERIFICATION" ? (
          <div className="space-y-2 text-center">
            <p className="text-display text-3xl font-bold uppercase tracking-wide sm:text-4xl">Thank you!</p>
            <p className="text-xs text-muted-foreground">
              Payment received for review. An organizer will review your UPI submission before your place is confirmed.
            </p>
            <WhatsAppCommunityInvite storageKey={`upnroll-wa-invite:${id}`} autoOpen required />
          </div>
        ) : registration.status === "CONFIRMED" ? (
          <div className="space-y-2 text-center">
            <p className="text-display text-3xl font-bold uppercase tracking-wide text-brand-cyan sm:text-4xl">Thank you!</p>
            <p className="text-xs text-muted-foreground">
              Your place is confirmed. Payment approved and your registration is locked for this event.
            </p>
            <WhatsAppCommunityInvite storageKey={`upnroll-wa-invite:${id}`} autoOpen required />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No action available for this registration&apos;s current status.</p>
        )}
      </div>
    </div>
  );
}