import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * Recomputes a single month's entry in `monthly_summaries` from the raw
 * `transactions` table. Shared between the plaid sync route and the
 * on-demand recompute endpoint.
 *
 * Excludes transactions whose `linked_reimbursement_id` is set — those are
 * reimbursement credits already accounted for via the parent's
 * `reimbursed_amount` (e.g. a Venmo payback against a group dinner).
 * Counting them as income would double-count.
 */
export async function recomputeMonthSummary(
  client: SupabaseClient,
  userId: string,
  year: number,
  month: number
) {
  const pad = (n: number) => String(n).padStart(2, "0")
  const startDate = `${year}-${pad(month)}-01`
  // JS Date with day=0 of next month = last day of target month
  const lastDay = new Date(year, month, 0).getDate()
  const endDate = `${year}-${pad(month)}-${pad(lastDay)}`

  const { data: txs, error } = await client
    .from("transactions")
    .select(
      "amount, category_id, date, is_group_pay, reimbursed_amount, linked_reimbursement_id"
    )
    .eq("user_id", userId)
    .eq("pending", false)
    .gte("date", startDate)
    .lte("date", endDate)

  if (error) throw error
  if (!txs) return

  let totalGross = 0
  let totalIncome = 0
  const categoryBreakdown: Record<string, number> = {}
  const dailyBreakdown: Record<string, number> = {}

  for (const tx of txs) {
    // Skip reimbursement children — they're folded into the parent's net
    // via `reimbursed_amount` below.
    if (tx.linked_reimbursement_id) continue

    const day = String(new Date(tx.date + "T00:00:00").getDate())
    if (tx.amount > 0) {
      totalGross += tx.amount
      const net = tx.amount - (tx.reimbursed_amount ?? 0)
      if (tx.category_id) {
        categoryBreakdown[tx.category_id] =
          (categoryBreakdown[tx.category_id] ?? 0) + net
      }
      dailyBreakdown[day] = (dailyBreakdown[day] ?? 0) + net
    } else {
      totalIncome += Math.abs(tx.amount)
    }
  }

  const totalReimbursed = txs
    .filter((t) => !t.linked_reimbursement_id && t.amount > 0)
    .reduce((sum, t) => sum + ((t.reimbursed_amount as number) ?? 0), 0)
  const totalNet = totalGross - totalReimbursed

  const { error: upsertError } = await client.from("monthly_summaries").upsert(
    {
      user_id: userId,
      year,
      month,
      total_gross: totalGross,
      total_net: totalNet,
      total_income: totalIncome,
      category_breakdown: categoryBreakdown,
      daily_breakdown: dailyBreakdown,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,year,month" }
  )

  if (upsertError) throw upsertError
}
