import { NextResponse, type NextRequest } from "next/server";
import { requireActor } from "@/server/auth/session";
import { fail } from "@/server/http/response";
import { listFightersForAdmin } from "@/server/services/fighterService";
import { buildCsv, buildExportFilename } from "@/features/admin/export-csv";

export async function GET(request: NextRequest) {
  try {
    const actor = await requireActor("ADMIN");
    const q = (request.nextUrl.searchParams.get("q") ?? "").trim().toLowerCase();
    const fighters = await listFightersForAdmin(actor);
    const filtered = q
      ? fighters.filter((fighter) => {
          const hay = [fighter.displayName, fighter.email, fighter.academy, fighter.cityState, fighter.userId]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return hay.includes(q);
        })
      : fighters;

    const csv = buildCsv(
      ["Full Name", "Email", "Academy", "City / State", "Weight Division", "Has Photo", "User ID"],
      filtered.map((fighter) => [
        fighter.displayName.trim() || "Unnamed grappler",
        fighter.email || "",
        fighter.academy || "",
        fighter.cityState || "",
        fighter.weightDivision || "",
        fighter.hasPhoto,
        fighter.userId,
      ])
    );

    const filename = buildExportFilename(q ? "upnroll-grapplers-filtered" : "upnroll-grapplers-roster");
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
