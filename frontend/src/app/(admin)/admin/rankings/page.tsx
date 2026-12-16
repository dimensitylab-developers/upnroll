import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { requireActor } from "@/server/auth/session";
import { listPublicRankings } from "@/server/services/rankingService";
import { listManualRankingsForAdmin } from "@/server/services/manualRankingService";
import { getChampionshipOverviewForAdmin } from "@/server/services/championshipAdminService";
import { RecalculateRankingsButton } from "@/features/rankings/recalculate-button";
import { ManualRankingForm } from "@/features/rankings/manual-ranking-form";
import { SuperfightOfferWorkflowForm } from "@/features/rankings/championship-admin-panels";
import { deleteManualRankingAction, updateEventPrizeStatusAction } from "@/features/rankings/actions";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";

/** Session/DB-bound route — allow blocking navigation under Cache Components. */
export const instant = false;

export const metadata: Metadata = { title: "Rankings" };

function formatRupees(minorUnits: number) {
  return `₹${(minorUnits / 100).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export default async function AdminRankingsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await connection();
  const actor = await requireActor("ADMIN");
  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);
  const pageSize = 25;

  const [rankings, manual, overview] = await Promise.all([
    listPublicRankings({ page, pageSize }),
    listManualRankingsForAdmin(actor),
    getChampionshipOverviewForAdmin(actor),
  ]);

  return (
    <div className="mx-auto max-w-5xl space-y-10 px-4 sm:px-6">
      <div>
        <h1 className="text-display mb-2 text-2xl font-semibold">Rankings &amp; Three-Event Championship</h1>
        <p className="text-sm text-muted-foreground">
          Computed records use Gold +5 / Silver +3 / Bronze +2 (both semi-finalists) / Participation +1 in divisions
          with ≥4 athletes. Promoted athletes carry 1 pt per prior event into Intermediate. Superfight requires ≥8
          athletes in EACH of Event 1, Event 2, and Event 3.
        </p>
      </div>

      {/* 3-Event Superfight Qualification Matrix */}
      <section className="space-y-3">
        <h2 className="text-display text-lg font-semibold">Superfight Qualification Matrix (≥8 in Event 1, 2 &amp; 3)</h2>
        <div className="overflow-x-auto border-2 border-black bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Class</TableHead>
                <TableHead>Event 1</TableHead>
                <TableHead>Event 2</TableHead>
                <TableHead>Event 3</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.superfightMatrix.map((row) => (
                <TableRow key={`${row.gender}-${row.weightBand}-${row.experienceLevel}`}>
                  <TableCell className="text-xs font-semibold uppercase tracking-wide">
                    {row.gender} · {row.weightBand} · {row.experienceLevel}
                  </TableCell>
                  <TableCell className={row.eventCounts.event1 >= 8 ? "font-semibold text-emerald-700" : "text-muted-foreground"}>
                    {row.eventCounts.event1}
                  </TableCell>
                  <TableCell className={row.eventCounts.event2 >= 8 ? "font-semibold text-emerald-700" : "text-muted-foreground"}>
                    {row.eventCounts.event2}
                  </TableCell>
                  <TableCell className={row.eventCounts.event3 >= 8 ? "font-semibold text-emerald-700" : "text-muted-foreground"}>
                    {row.eventCounts.event3}
                  </TableCell>
                  <TableCell className="text-xs">
                    {row.eligible ? (
                      <span className="font-semibold text-brand-red">ELIGIBLE (Top 2 qualify)</span>
                    ) : (
                      <span className="text-muted-foreground">{row.reason}</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {overview.superfightMatrix.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                    No confirmed championship registrations yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* ₹5,000 Event Cash Prize Eligibility & Approvals */}
      <section className="space-y-3">
        <h2 className="text-display text-lg font-semibold">Event Cash Prizes (₹5,000 per eligible weight class)</h2>
        <div className="overflow-x-auto border-2 border-black bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Event &amp; Division</TableHead>
                <TableHead>Winner</TableHead>
                <TableHead>Athletes</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {overview.prizes.map((prize) => (
                <TableRow key={prize.id}>
                  <TableCell className="text-xs">
                    <div className="font-semibold">{prize.eventName}</div>
                    <div className="text-muted-foreground">{prize.divisionName}</div>
                  </TableCell>
                  <TableCell className="text-sm font-medium">{prize.winnerName}</TableCell>
                  <TableCell className="tabular-nums">{prize.divisionAthleteCount}</TableCell>
                  <TableCell className="font-semibold tabular-nums">{formatRupees(prize.amountMinorUnits)}</TableCell>
                  <TableCell className="text-xs">
                    <span className="font-semibold uppercase">{prize.status.replace("_", " ")}</span>
                    <div className="text-[11px] text-muted-foreground">{prize.reason}</div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {prize.eligible && prize.status === "PENDING_APPROVAL" ? (
                        <form action={updateEventPrizeStatusAction}>
                          <input type="hidden" name="prizeId" value={prize.id} />
                          <input type="hidden" name="status" value="APPROVED" />
                          <button type="submit" className="border border-black bg-white px-2 py-1 text-[11px] font-semibold uppercase hover:bg-brand-red hover:text-white">
                            Approve
                          </button>
                        </form>
                      ) : null}
                      {prize.eligible && (prize.status === "PENDING_APPROVAL" || prize.status === "APPROVED") ? (
                        <form action={updateEventPrizeStatusAction}>
                          <input type="hidden" name="prizeId" value={prize.id} />
                          <input type="hidden" name="status" value="PAID" />
                          <button type="submit" className="border border-black bg-black px-2 py-1 text-[11px] font-semibold uppercase text-white hover:bg-brand-red">
                            Mark Paid
                          </button>
                        </form>
                      ) : null}
                      {prize.status !== "INELIGIBLE" && prize.status !== "PAID" ? (
                        <form action={updateEventPrizeStatusAction}>
                          <input type="hidden" name="prizeId" value={prize.id} />
                          <input type="hidden" name="status" value="INELIGIBLE" />
                          <button type="submit" className="text-[11px] font-semibold uppercase text-brand-red underline">
                            Ineligible
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {overview.prizes.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-6 text-center text-sm text-muted-foreground">
                    No decided event division winners yet. Run Recalculate after a bracket finishes.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </section>

      {/* Post-Announcement Superfight Offer Manager */}
      <section className="space-y-4">
        <SuperfightOfferWorkflowForm />
        {overview.offers.length > 0 ? (
          <ul className="space-y-2">
            {overview.offers.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 border-2 border-black bg-white px-3 py-2 text-xs">
                <span>
                  <strong className="uppercase">{o.scope}</strong> — Status: <strong>{o.status}</strong> · Opponent:{" "}
                  {o.opponentResponse} · 3rd-ranked: {o.thirdRankedResponse} · Bonus:{" "}
                  {o.bonusAwarded
                    ? o.configuredWinnerBonusMinorUnits != null
                      ? formatRupees(o.configuredWinnerBonusMinorUnits)
                      : "Organiser TBD"
                    : "None (Cancelled)"}
                </span>
                {o.notes ? <span className="text-muted-foreground">{o.notes}</span> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {/* Computed Standings (Paginated + Points Explanation) */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-display text-lg font-semibold">Computed records (Page {page})</h2>
          <RecalculateRankingsButton />
        </div>
        <div className="mt-4 overflow-x-auto border-2 border-black bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rank</TableHead>
                <TableHead>Grappler</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Record</TableHead>
                <TableHead>Points</TableHead>
                <TableHead>Breakdown &amp; Superfight</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rankings.map((r) => (
                <TableRow key={`${r.userId}-${r.gender}-${r.weightBand}-${r.experienceLevel}`}>
                  <TableCell>#{r.rank}</TableCell>
                  <TableCell>
                    <Link href={`/admin/grapplers/${r.userId}`} className="font-medium underline hover:text-brand-red">
                      {r.displayName}
                    </Link>
                  </TableCell>
                  <TableCell className="text-xs uppercase tracking-wide text-muted-foreground">
                    {[r.gender, r.weightBand, r.experienceLevel].filter(Boolean).join(" · ") || "—"}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {r.wins}-{r.losses}
                  </TableCell>
                  <TableCell className="font-semibold tabular-nums">
                    {r.points}
                    {r.carriedPoints > 0 ? (
                      <span className="block text-[10px] font-normal text-muted-foreground">
                        ({r.carriedPoints} carried)
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-xs">
                    {!r.superfightEligibleByPromotion ? (
                      <p className="font-semibold text-brand-red">
                        {r.superfightIneligibleReason || "Superfight ineligible (promoted after Event 2)"}
                      </p>
                    ) : null}
                    {r.pointsBreakdown.length > 0 ? (
                      <ul className="space-y-0.5 text-[11px] text-muted-foreground">
                        {r.pointsBreakdown.map((item, i) => (
                          <li key={i}>
                            E{item.eventNumber} {item.eventName}: {item.medal} (+{item.pointsAwarded}) — {item.reason}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {rankings.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                    No rankings on this page.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs">
          {page > 1 ? (
            <Link
              href={`/admin/rankings?page=${page - 1}`}
              className="border-2 border-black bg-white px-3 py-1.5 font-semibold uppercase tracking-wider"
            >
              ← Previous {pageSize}
            </Link>
          ) : (
            <span />
          )}
          {rankings.length === pageSize ? (
            <Link
              href={`/admin/rankings?page=${page + 1}`}
              className="border-2 border-black bg-white px-3 py-1.5 font-semibold uppercase tracking-wider"
            >
              Next {pageSize} →
            </Link>
          ) : null}
        </div>
      </div>

      {/* Manual Overrides (Preserved) */}
      <div className="space-y-4 border-t-2 border-black/15 pt-8">
        <ManualRankingForm />
        <div className="space-y-3">
          <h2 className="text-display text-lg font-semibold">Manual entries</h2>
          <ul className="space-y-2">
            {manual.map((entry) => (
              <li key={String(entry._id)} className="flex flex-wrap items-center justify-between gap-3 border-2 border-black bg-white px-3 py-2 text-sm">
                <span>
                  #{entry.rank} {entry.displayName}
                  {entry.weightBand ? ` · ${entry.weightBand}` : ""}
                  {entry.published ? "" : " · draft"}
                </span>
                <form action={deleteManualRankingAction}>
                  <input type="hidden" name="id" value={String(entry._id)} />
                  <button type="submit" className="text-xs font-semibold uppercase tracking-wider text-brand-red underline">
                    Remove
                  </button>
                </form>
              </li>
            ))}
            {manual.length === 0 && <p className="text-sm text-muted-foreground">No manual rankings yet.</p>}
          </ul>
        </div>
      </div>
    </div>
  );
}
