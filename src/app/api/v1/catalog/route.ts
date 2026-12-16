import { NextResponse } from "next/server";
import { CATALOG, MUSCLE_LABEL } from "@/lib/catalog";

/** GET /api/v1/catalog → the exercise catalog (public, cacheable). Apps cache it by `version`. */
export const dynamic = "force-static";

export function GET() {
  const exercises = CATALOG.map(({ tags: _tags, ...e }) => e);
  const version = String(exercises.length) + ":" + exercises.map((e) => e.slug).join(",").length;
  return NextResponse.json({ version, muscleLabels: MUSCLE_LABEL, exercises }, { headers: { "cache-control": "public, max-age=3600" } });
}
