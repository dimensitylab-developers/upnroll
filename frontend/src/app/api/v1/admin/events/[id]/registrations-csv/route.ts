import { NextResponse } from "next/server";
import { requireActor } from "@/server/auth/session";
import { fail } from "@/server/http/response";
import { getEventForAdmin } from "@/server/services/eventService";
import { listRegistrationsForEvent } from "@/server/services/registrationService";
import { buildCsv, buildExportFilename } from "@/features/admin/export-csv";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireActor("ADMIN");
    const { id } = await context.params;
    const [event, registrations] = await Promise.all([
      getEventForAdmin(actor, id),
      listRegistrationsForEvent(actor, id),
    ]);

    const csv = buildCsv(
      [
        "Event",
        "Full Name",
        "Email",
        "Mobile",
        "Division",
        "Academy",
        "Belt Rank",
        "Gender",
        "Age",
        "City / State",
        "Status",
        "User ID",
      ],
      registrations.map((registration) => [
        event.name,
        registration.fighterName,
        registration.fighter?.email ?? "",
        registration.fighter?.mobile ?? "",
        registration.divisionName,
        registration.fighter?.academy ?? "",
        registration.fighter?.beltRank ?? "",
        registration.fighter?.gender ?? "",
        registration.fighter?.age ?? "",
        registration.fighter?.cityState ?? "",
        registration.status.replaceAll("_", " "),
        String(registration.userId),
      ])
    );

    const filename = buildExportFilename(`${event.slug}-registrations`);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return fail(err);
  }
}
