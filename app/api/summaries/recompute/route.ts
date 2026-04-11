import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { recomputeMonthSummary } from "@/lib/summaries"

/**
 * Recomputes a single month's `monthly_summaries` row for the current user.
 * Called from the client after operations that mutate spend/reimbursement
 * math (e.g. linking a reimbursement to a group-pay parent), since the
 * pre-computed summary powers the dashboard.
 *
 * Body: `{ year: number, month: number }` — defaults to current month.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await request.json().catch(() => ({}))
  const now = new Date()
  const year = Number(body.year ?? now.getFullYear())
  const month = Number(body.month ?? now.getMonth() + 1)

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    return NextResponse.json({ error: "Invalid year/month" }, { status: 400 })
  }

  try {
    await recomputeMonthSummary(supabase as any, user.id, year, month)
  } catch (err: any) {
    console.error("[summaries/recompute] failed", err?.message ?? err)
    return NextResponse.json(
      { error: err?.message ?? "Recompute failed" },
      { status: 500 }
    )
  }

  return NextResponse.json({ ok: true, year, month })
}
