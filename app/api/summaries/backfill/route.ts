import { NextResponse } from "next/server"
import { createClient, createServiceClient } from "@/lib/supabase/server"
import { recomputeMonthSummary } from "@/lib/summaries"

/**
 * Recomputes `monthly_summaries` rows for every month that has at least
 * one transaction belonging to the authenticated user.
 *
 * Use case: after Plaid's historical backfill delivers transactions for
 * past months, or after schema/logic changes that require re-deriving
 * historical summaries. The regular sync route only recomputes months
 * touched by its current run, so a separate backfill is needed to cover
 * months where transactions already exist but no summary row does.
 *
 * POST /api/summaries/backfill
 * Body: none
 * Response: { recomputed: number, months: string[], errors: [...] }
 */
export async function POST() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const service = createServiceClient()

  // Pull every transaction date for this user and bucket into unique YYYY-MM.
  // Using the service client here so we can bypass RLS cleanly; we filter by
  // user_id explicitly so there's no leak risk.
  const { data: rows, error } = await service
    .from("transactions")
    .select("date")
    .eq("user_id", user.id)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const months = new Set<string>()
  for (const row of rows ?? []) {
    const d = (row as { date: string | null }).date
    if (d) months.add(d.slice(0, 7))
  }

  const errors: Array<{ year: number; month: number; message: string }> = []
  for (const ym of months) {
    const [yStr, mStr] = ym.split("-")
    const y = Number(yStr)
    const m = Number(mStr)
    try {
      await recomputeMonthSummary(service as any, user.id, y, m)
    } catch (err: any) {
      errors.push({
        year: y,
        month: m,
        message: err?.message ?? String(err),
      })
    }
  }

  return NextResponse.json({
    recomputed: months.size - errors.length,
    months: Array.from(months).sort(),
    errors,
  })
}
