import { NextResponse, type NextRequest } from "next/server";
import { cachedRankingBoardPage } from "@/lib/public-reads";
import { fail } from "@/server/http/response";

/**
 * Paginated public rankings endpoint (Part 12 Issue B).
 * Query params:
 *  - level: beginner | intermediate (default: beginner)
 *  - gender: MALE | FEMALE (optional)
 *  - weightBand: e.g. -55, -60, +60 (women) or -55, 55-65, 65-75, 75-85, +85 (men) (optional)
 *  - page: 1-based page number (default: 1)
 *  - pageSize: 1..50 (default: 25)
 *  - search: name/academy substring filter (optional)
 */
export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const rawLevel = (sp.get("level") ?? "beginner").toUpperCase();
    const level: "BEGINNER" | "INTERMEDIATE" = rawLevel === "INTERMEDIATE" ? "INTERMEDIATE" : "BEGINNER";

    const rawGender = (sp.get("gender") ?? "").toUpperCase();
    const gender: "MALE" | "FEMALE" | undefined =
      rawGender === "MALE" || rawGender === "FEMALE" ? rawGender : undefined;

    const weightBand = sp.get("weightBand")?.trim() || undefined;
    const pageRaw = Number.parseInt(sp.get("page") ?? "1", 10);
    const pageSizeRaw = Number.parseInt(sp.get("pageSize") ?? "25", 10);
    const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
    const pageSize = Number.isFinite(pageSizeRaw) && pageSizeRaw > 0 ? Math.min(50, pageSizeRaw) : 25;
    const search = sp.get("search")?.trim().slice(0, 80) || undefined;

    const data = await cachedRankingBoardPage({
      level,
      gender,
      weightBand,
      page,
      pageSize,
      search,
    });

    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
      },
    });
  } catch (err) {
    return fail(err);
  }
}
