import { notFound } from "next/navigation";
import { requireActor } from "@/server/auth/session";
import { NotFoundError } from "@/server/http/errors";
import { getEventForAdmin, listDivisionsForEvent } from "@/server/services/eventService";
import { CreateDivisionForm } from "@/features/events/create-division-form";
import { SeedDivisionsButton } from "@/features/events/seed-divisions-button";
import { DivisionMergeForm } from "@/features/events/division-merge-form";
import { updateDivisionFormatAction } from "@/features/events/actions";
import { PageBackLink } from "@/components/layout/page-back-link";

/** Session/DB-bound route — allow blocking navigation under Cache Components. */
export const instant = false;

export default async function AdminDivisionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const actor = await requireActor("ADMIN");
  let event;
  try {
    event = await getEventForAdmin(actor, id);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }
  const divisions = await listDivisionsForEvent(id);
  const nameById = new Map(divisions.map((d) => [String(d._id), d.name]));

  return (
    <div className="mx-auto max-w-2xl space-y-8 px-0 sm:px-6">
      <PageBackLink href={`/admin/events/${id}`} label="Back to event" />
      <div className="manga-panel p-5 sm:p-8">
        <h1 className="text-display mb-1 text-2xl font-semibold break-words">Divisions — {event.name}</h1>
        <p className="mb-4 text-sm text-muted-foreground">
          Use the seed for the approved Road to Super Fight grid (women -55 / -60 / +60 kg and men -55 / 55-65 / 65-75 / 75-85 / 85+ kg × beginner/intermediate), or add a custom division below.
        </p>
        <div className="mb-6">
          <SeedDivisionsButton eventId={id} />
        </div>
        <CreateDivisionForm eventId={id} />
      </div>

      <DivisionMergeForm
        eventId={id}
        divisions={divisions.map((d) => ({
          id: String(d._id),
          name: d.name,
          merged: Boolean(d.mergedIntoDivisionId),
        }))}
      />

      <div className="space-y-2">
        {divisions.map((d) => {
          const divisionId = String(d._id);
          const mergedInto = d.mergedIntoDivisionId ? nameById.get(String(d.mergedIntoDivisionId)) ?? "another division" : null;
          const format = (d.tournamentFormat ?? "SINGLE_ELIMINATION") as "SINGLE_ELIMINATION" | "ROUND_ROBIN";
          return (
            <div key={divisionId} className="manga-panel space-y-2 p-3 text-sm">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span className="font-medium">{d.name}</span>{" "}
                  <span className="text-muted-foreground">· {d.discipline}</span>
                  <span className="ml-2 text-xs text-muted-foreground">Capacity {d.capacity}</span>
                </div>

                {!mergedInto ? (
                  <form action={updateDivisionFormatAction} className="flex items-center gap-1.5">
                    <input type="hidden" name="eventId" value={id} />
                    <input type="hidden" name="divisionId" value={divisionId} />
                    <select
                      name="tournamentFormat"
                      defaultValue={format}
                      aria-label={`Format for ${d.name}`}
                      className="border-2 border-black bg-white px-2 py-1 text-xs"
                    >
                      <option value="SINGLE_ELIMINATION">Single Elimination</option>
                      <option value="ROUND_ROBIN">Round Robin</option>
                    </select>
                    <button
                      type="submit"
                      className="border-2 border-black bg-black px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-brand-red"
                    >
                      Save
                    </button>
                  </form>
                ) : (
                  <span className="text-xs font-semibold uppercase tracking-wider text-brand-red">
                    Merged into {mergedInto}
                  </span>
                )}
              </div>

              {d.mergeRuleNotes ? (
                <p className="border-t border-black/10 pt-1.5 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Merge rules:</span> {d.mergeRuleNotes}
                </p>
              ) : null}
            </div>
          );
        })}
        {divisions.length === 0 && <p className="text-sm text-muted-foreground">No divisions yet.</p>}
      </div>
    </div>
  );
}
