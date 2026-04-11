import type { SupabaseClient } from "@supabase/supabase-js"

/**
 * Recomputes a single month's entry in `monthly_summaries` from the raw
 * `transactions` table. Shared between the plaid sync route and the
 * on-demand recompute endpoint.
 *
 * Exclusions:
 * - Reimbursement children (`linked_reimbursement_id` set): already
 *   accounted for via the parent's `reimbursed_amount`; counting them
 *   as income would double-count.
 * - Transfers (category = "Transfers"): movement between your own
 *   accounts — e.g. credit card autopay payments — aren't spend or
 *   income, they're just balance shuffles. The actual purchases are
 *   already captured at the card-swipe level.
 * - Orphaned Plaid rows (account_id null but plaid_transaction_id set):
 *   leftovers from removed plaid_items, should not contribute to totals.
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

  // Look up the "Transfers" category id so we can exclude its rows.
  const { data: transferCat } = await client
    .from("categories")
    .select("id")
    .eq("user_id", userId)
    .eq("name", "Transfers")
    .maybeSingle()
  const transferCategoryId = (transferCat as { id: string } | null)?.id ?? null

  const { data: txs, error } = await client
    .from("transactions")
    .select(
      "amount, category_id, date, is_group_pay, reimbursed_amount, linked_reimbursement_id, account_id, plaid_transaction_id"
    )
    .eq("user_id", userId)
    .eq("pending", false)
    .gte("date", startDate)
    .lte("date", endDate)
    .or("account_id.not.is.null,plaid_transaction_id.is.null")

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
    // Skip self-transfers (credit card payments, bank transfers).
    if (transferCategoryId && tx.category_id === transferCategoryId) continue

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
    .filter(
      (t) =>
        !t.linked_reimbursement_id &&
        t.amount > 0 &&
        (!transferCategoryId || t.category_id !== transferCategoryId)
    )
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
