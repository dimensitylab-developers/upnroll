import Link from "next/link";
import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/session";
import { NotFoundError } from "@/server/http/errors";
import { getEventForAdmin, listDivisionsForEvent } from "@/server/services/eventService";
import { EventStatusForm } from "@/features/events/event-status-form";
import { MatCountForm } from "@/features/events/mat-count-form";
import { EditEventForm } from "@/features/events/edit-event-form";
import { EditDivisionForm } from "@/features/events/edit-division-form";
import { PaymentQrForm } from "@/features/events/payment-qr-form";
import { listRegistrationsForEvent } from "@/server/services/registrationService";
import { listCouponsForEvent } from "@/server/services/couponService";
import { listPaymentOptionsForAdmin } from "@/server/services/paymentOptionService";
import { EventPaymentsPanel } from "@/features/payments/event-payments-panel";
import { isActiveRegistration } from "@/server/services/registrationStateMachine";
import { WithdrawButton } from "@/features/registrations/withdraw-button";
import { AdminEmpty } from "@/features/admin/ui/admin-empty";
import { AdminSection } from "@/features/admin/ui/admin-section";
import { AdminStamp } from "@/features/admin/ui/admin-stamp";
import { Badge } from "@/components/ui/badge";
import { PageBackLink } from "@/components/layout/page-back-link";

/** Session/DB-bound route — allow blocking navigation under Cache Components. */
export const instant = false;

const PAGE_SIZE = 25;

const DOORS = [
  { path: "divisions", label: "Divisions" },
  { path: "gyms", label: "Gym names" },
  { path: "brackets", label: "Brackets" },
  { path: "matches", label: "Matches" },
  { path: "payments", label: "Fees & coupons" },
  { path: "scoring-rules", label: "Scoring rules" },
] as const;

export default async function AdminEventDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const [{ id }, { page: pageParam, q = "" }] = await Promise.all([params, searchParams]);
  const actor = await requireActor("ADMIN");
  let event;
  try {
    event = await getEventForAdmin(actor, id);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }
  const [divisions, registrations, paymentOptions, coupons] = await Promise.all([
    listDivisionsForEvent(id),
    listRegistrationsForEvent(actor, id),
    listPaymentOptionsForAdmin(actor, id),
    listCouponsForEvent(actor, id),
  ]);
  const hasQr = Boolean(event.paymentInstructions?.qrImageKey);

  const needle = q.trim().toLowerCase();
  const filteredRegistrations = needle
    ? registrations.filter((reg) => {
        const hay = [
          reg.fighterName,
          reg.divisionName,
          reg.fighter?.email,
          reg.fighter?.academy,
          reg.status,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(needle);
      })
    : registrations;

  const totalPages = Math.max(1, Math.ceil(filteredRegistrations.length / PAGE_SIZE));
  const page = Math.min(totalPages, Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1));
  const startIdx = (page - 1) * PAGE_SIZE;
  const pageRegistrations = filteredRegistrations.slice(startIdx, startIdx + PAGE_SIZE);

  const pageHref = (targetPage: number) => {
    const qs = new URLSearchParams();
    if (needle) qs.set("q", q.trim());
    if (targetPage > 1) qs.set("page", String(targetPage));
    const query = qs.toString();
    return `/admin/events/${id}${query ? `?${query}` : ""}#registrations`;
  };

  return (
    <div className="space-y-10">
      <PageBackLink href="/admin/events" label="Back to events" />

      <section className="border-2 border-black bg-black px-5 py-7 text-white shadow-[8px_8px_0_0_#c8102e] sm:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-red">Event hub</p>
            <h1 className="text-display mt-2 text-3xl font-semibold break-words">{event.name}</h1>
            <p className="mt-2 text-sm text-white/70">
              {event.slug} · {event.venue || "Venue TBA"} ·{" "}
              {new Date(event.startDate).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
            </p>
          </div>
          <Badge className="border-white bg-brand-red text-white">{event.status.replaceAll("_", " ")}</Badge>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">
          {DOORS.map((door) => (
            <Link
              key={door.path}
              href={`/admin/events/${id}/${door.path}`}
              className="inline-flex -skew-x-12 border-2 border-black bg-white px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black shadow-[4px_4px_0_0_#c8102e]"
            >
              <span className="inline-block skew-x-12">{door.label}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="border-2 border-black bg-white p-5 shadow-[6px_6px_0_0_#000] sm:p-6">
          <AdminStamp>Status &amp; mats</AdminStamp>
          <EventStatusForm eventId={id} currentStatus={event.status} />
          <div className="mt-6">
            <MatCountForm eventId={id} matCount={event.matCount ?? 1} />
          </div>
        </div>
        <div className="border-2 border-black bg-white p-5 shadow-[6px_6px_0_0_#000] sm:p-6">
          <AdminStamp>Default payment QR</AdminStamp>
          <p className="mb-4 text-sm text-muted-foreground">
            Quick upload for the default fee QR. For discount tiers and coupon codes, use the section below or{" "}
            <Link href={`/admin/events/${id}/payments`} className="font-semibold text-brand-red underline">
              Fees &amp; coupons
            </Link>
            .
          </p>
          <PaymentQrForm eventId={id} hasQr={hasQr} />
        </div>
      </div>

      <AdminSection title="Fees, QR options & coupons" actionHref={`/admin/events/${id}/payments`} actionLabel="Open full page →">
        <p className="mb-4 text-sm text-muted-foreground">
          Create payment tiers (for example ₹2500 / ₹1500 / ₹2000), upload each QR, then generate single-use coupon codes linked to a tier.
        </p>
        <EventPaymentsPanel
          eventId={id}
          upiId={event.paymentInstructions?.upiId ?? ""}
          payeeName={event.paymentInstructions?.payeeName ?? ""}
          options={paymentOptions}
          coupons={coupons.map((c) => ({
            _id: String(c._id),
            code: c.code,
            status: c.status,
            paymentOptionId: String(c.paymentOptionId),
            effectivelyExpired: Boolean(c.effectivelyExpired),
          }))}
        />
      </AdminSection>

      <AdminSection title="Overview">
        <div className="border-2 border-black bg-white p-5 shadow-[6px_6px_0_0_#000] sm:p-6">
          <EditEventForm
            eventId={id}
            name={event.name}
            description={event.description ?? ""}
            venue={event.venue ?? ""}
            startDate={event.startDate}
            registrationOpensAt={event.registrationOpensAt}
            registrationClosesAt={event.registrationClosesAt}
            feeMinorUnits={event.paymentInstructions?.feeMinorUnits ?? 0}
            currency={event.paymentInstructions?.currency ?? "INR"}
          />
        </div>
      </AdminSection>

      <AdminSection title="Divisions" actionHref={`/admin/events/${id}/divisions`} actionLabel="Full divisions page →">
        <div className="space-y-3">
          {divisions.map((d) => (
            <div key={String(d._id)} className="border-2 border-black bg-white p-4 shadow-[4px_4px_0_0_#000]">
              <p className="text-sm text-muted-foreground">
                Filled {d.filledCount ?? 0} / {d.capacity}
              </p>
              <EditDivisionForm
                eventId={id}
                divisionId={String(d._id)}
                name={d.name}
                discipline={d.discipline}
                capacity={d.capacity}
              />
            </div>
          ))}
          {divisions.length === 0 && <AdminEmpty>No divisions yet. Create them on the divisions page.</AdminEmpty>}
        </div>
      </AdminSection>

      <div id="registrations">
        <AdminSection title={`Registrations (${filteredRegistrations.length})`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Showing {pageRegistrations.length > 0 ? `${startIdx + 1}–${startIdx + pageRegistrations.length}` : "0"} of{" "}
              {filteredRegistrations.length} registrations (Page {page} of {totalPages}).
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <form action={`/admin/events/${id}#registrations`} method="get" className="flex items-center gap-1.5">
                <input
                  type="search"
                  name="q"
                  defaultValue={q}
                  placeholder="Search athlete, gym, division…"
                  aria-label="Search registrations"
                  className="w-52 border-2 border-black bg-white px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="border-2 border-black bg-black px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-brand-red"
                >
                  Filter
                </button>
                {needle ? (
                  <Link
                    href={`/admin/events/${id}#registrations`}
                    className="border-2 border-black bg-white px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider"
                  >
                    Clear
                  </Link>
                ) : null}
              </form>
              <a
                href={`/api/v1/admin/events/${id}/registrations-csv`}
                download
                className="border-2 border-black bg-white px-3 py-1.5 text-xs font-semibold uppercase tracking-wider shadow-[3px_3px_0_0_#000] hover:bg-brand-red hover:text-white"
              >
                Export full sheet (CSV)
              </a>
            </div>
          </div>

          <div className="space-y-3">
            {pageRegistrations.map((registration) => (
              <article key={String(registration._id)} className="border-2 border-black bg-white p-4 shadow-[5px_5px_0_0_#000] sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Full name (as per ID)</p>
                    <p className="text-display text-xl font-semibold">{registration.fighterName}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{registration.divisionName}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm text-muted-foreground">{registration.status.replaceAll("_", " ")}</span>
                    {registration.fighter ? (
                      <Link
                        href={`/admin/grapplers/${registration.fighter.userId}`}
                        className="text-xs font-semibold uppercase tracking-wider text-brand-red"
                      >
                        Open sheet →
                      </Link>
                    ) : (
                      <span className="text-sm text-muted-foreground">No profile yet</span>
                    )}
                    {isActiveRegistration(registration.status) && <WithdrawButton registrationId={String(registration._id)} />}
                  </div>
                </div>
              </article>
            ))}
            {pageRegistrations.length === 0 && <AdminEmpty>No registrations match.</AdminEmpty>}
          </div>

          {totalPages > 1 ? (
            <nav aria-label="Registrations pagination" className="mt-4 flex items-center justify-between text-xs">
              {page > 1 ? (
                <Link
                  href={pageHref(page - 1)}
                  className="border-2 border-black bg-white px-3 py-1.5 font-semibold uppercase tracking-wider"
                >
                  ← Previous {PAGE_SIZE}
                </Link>
              ) : (
                <span />
              )}
              <span className="text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              {page < totalPages ? (
                <Link
                  href={pageHref(page + 1)}
                  className="border-2 border-black bg-white px-3 py-1.5 font-semibold uppercase tracking-wider"
                >
                  Next {PAGE_SIZE} →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </AdminSection>
      </div>
    </div>
  );
}
