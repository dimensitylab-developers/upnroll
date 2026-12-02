import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/session";
import { NotFoundError } from "@/server/http/errors";
import { getEventForAdmin } from "@/server/services/eventService";
import { listEventGymRoster } from "@/server/services/gymNormalizeService";
import { GymNormalizePanel } from "@/features/admin/gym-normalize-panel";
import { PageBackLink } from "@/components/layout/page-back-link";
import Link from "next/link";

/** Session/DB-bound route — allow blocking navigation under Cache Components. */
export const instant = false;

export default async function AdminEventGymsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireActor("ADMIN");
  let event;
  try {
    event = await getEventForAdmin(actor, id);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }
  const rows = await listEventGymRoster(actor, id);

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-0 sm:px-6">
      <PageBackLink href={`/admin/events/${id}`} label="Back to event" />

      <section className="border-2 border-black bg-black px-5 py-7 text-white shadow-[8px_8px_0_0_#c8102e] sm:px-8">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-red">After registration closes</p>
        <h1 className="text-display mt-2 text-3xl font-semibold">Gym names</h1>
        <p className="mt-2 max-w-2xl text-sm text-white/70">
          Align academy spellings for{" "}
          <Link href={`/admin/events/${id}`} className="underline">
            {event.name}
          </Link>{" "}
          so brackets can treat teammates as the same gym.
        </p>
      </section>

      <GymNormalizePanel eventId={id} rows={rows} />
    </div>
  );
}
