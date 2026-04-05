import { NextRequest, NextResponse } from "next/server"
import { createClient, createServiceClient } from "@/lib/supabase/server"
import { plaidClient } from "@/lib/plaid"
import { mapPlaidCategory } from "@/lib/categories"

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}))
  const { item_id, user_id: bodyUserId } = body

  // Auth: either called by authenticated user or server-to-server with user_id
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const userId = user?.id ?? bodyUserId

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  // Use service client for writes (bypasses RLS for server-side sync)
  const service = createServiceClient()

  // Get the Plaid item(s) to sync
  let itemsQuery = service.from("plaid_items").select("*").eq("user_id", userId)
  if (item_id) itemsQuery = itemsQuery.eq("item_id", item_id)
  const { data: plaidItems, error: itemsError } = await itemsQuery

  if (itemsError || !plaidItems?.length) {
    return NextResponse.json({ synced: 0 })
  }

  // Get categories for mapping
  const { data: categories } = await service
    .from("categories")
    .select("id, name")
    .eq("user_id", userId)

  const categoryMap = new Map(categories?.map((c: { name: string; id: string }) => [c.name, c.id]) ?? [])

  // Get merchant → category rules
  const { data: rules } = await service
    .from("merchant_category_rules")
    .select("merchant_name, category_id")
    .eq("user_id", userId)

  const merchantRuleMap = new Map(rules?.map((r: { merchant_name: string; category_id: string }) => [r.merchant_name.toLowerCase(), r.category_id]) ?? [])

  let totalSynced = 0

  for (const plaidItem of plaidItems) {
    // Get accounts for this item
    const accountsResponse = await plaidClient.accountsGet({
      access_token: plaidItem.access_token,
    })

    // Upsert accounts
    for (const acct of accountsResponse.data.accounts) {
      await service.from("accounts").upsert({
        user_id: userId,
        plaid_item_id: plaidItem.id,
        plaid_account_id: acct.account_id,
        name: acct.name,
        official_name: acct.official_name ?? null,
        type: acct.type,
        subtype: acct.subtype ?? null,
        mask: acct.mask ?? null,
      }, { onConflict: "plaid_account_id" })
    }

    // Get accounts we just upserted (to get local IDs)
    const { data: dbAccounts } = await service
      .from("accounts")
      .select("id, plaid_account_id")
      .eq("plaid_item_id", plaidItem.id)

    const accountIdMap = new Map(dbAccounts?.map((a: { plaid_account_id: string; id: string }) => [a.plaid_account_id, a.id]) ?? [])

    // Incremental sync using cursor
    let cursor = plaidItem.cursor ?? undefined
    let hasMore = true

    while (hasMore) {
      const syncResponse = await plaidClient.transactionsSync({
        access_token: plaidItem.access_token,
        cursor,
        count: 500,
      })

      const { added, modified, removed, next_cursor, has_more } = syncResponse.data

      // Process added + modified transactions
      for (const tx of [...added, ...modified]) {
        const merchantKey = (tx.merchant_name ?? tx.name ?? "").toLowerCase()
        const categoryName = mapPlaidCategory(tx.personal_finance_category?.primary ?? tx.category?.[0] ?? null)

        const categoryId =
          merchantRuleMap.get(merchantKey) ??
          categoryMap.get(categoryName) ??
          categoryMap.get("Other") ??
          null

        await service.from("transactions").upsert({
          user_id: userId,
          account_id: accountIdMap.get(tx.account_id) ?? null,
          plaid_transaction_id: tx.transaction_id,
          date: tx.date,
          amount: tx.amount, // Plaid: positive = debit, negative = credit
          merchant_name: tx.merchant_name ?? tx.name,
          description: tx.name,
          plaid_category: tx.personal_finance_category?.primary ?? tx.category?.join(", ") ?? null,
          category_id: categoryId,
          pending: tx.pending,
        }, { onConflict: "plaid_transaction_id" })

        totalSynced++
      }

      // Remove deleted transactions
      for (const removed_tx of removed) {
        await service
          .from("transactions")
          .delete()
          .eq("plaid_transaction_id", removed_tx.transaction_id)
          .eq("user_id", userId)
      }

      cursor = next_cursor
      hasMore = has_more
    }

    // Save new cursor and sync timestamp
    await service
      .from("plaid_items")
      .update({ cursor, last_synced_at: new Date().toISOString() })
      .eq("id", plaidItem.id)
  }

  // Recompute monthly summaries for affected months
  await recomputeCurrentMonthSummary(userId, service)

  return NextResponse.json({ synced: totalSynced })
}

async function recomputeCurrentMonthSummary(userId: string, service: ReturnType<typeof createServiceClient>) {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + 1

  const startDate = `${year}-${String(month).padStart(2, "0")}-01`
  const endDate = `${year}-${String(month).padStart(2, "0")}-31`

  const { data: txs } = await service
    .from("transactions")
    .select("amount, category_id, date, is_group_pay, reimbursed_amount")
    .eq("user_id", userId)
    .eq("pending", false)
    .gte("date", startDate)
    .lte("date", endDate)

  if (!txs) return

  let totalGross = 0
  let totalIncome = 0
  const categoryBreakdown: Record<string, number> = {}
  const dailyBreakdown: Record<string, number> = {}

  for (const tx of txs) {
    const day = String(new Date(tx.date + "T00:00:00").getDate())
    if (tx.amount > 0) {
      totalGross += tx.amount
      const net = tx.amount - (tx.reimbursed_amount ?? 0)
      if (tx.category_id) {
        categoryBreakdown[tx.category_id] = (categoryBreakdown[tx.category_id] ?? 0) + net
      }
      dailyBreakdown[day] = (dailyBreakdown[day] ?? 0) + net
    } else {
      totalIncome += Math.abs(tx.amount)
    }
  }

  const totalNet = totalGross - txs
    .filter((t: any) => t.amount > 0)
    .map((t: any) => (t.reimbursed_amount as number) ?? 0)
    .reduce((a: number, b: number) => a + b, 0)

  await service.from("monthly_summaries").upsert({
    user_id: userId,
    year,
    month,
    total_gross: totalGross,
    total_net: totalNet,
    total_income: totalIncome,
    category_breakdown: categoryBreakdown,
    daily_breakdown: dailyBreakdown,
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,year,month" })
}
