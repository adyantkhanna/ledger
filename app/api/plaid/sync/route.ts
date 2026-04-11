import { NextRequest, NextResponse } from "next/server"
import { createClient, createServiceClient } from "@/lib/supabase/server"
import { plaidClient } from "@/lib/plaid"
import { mapPlaidCategory } from "@/lib/categories"
import { recomputeMonthSummary } from "@/lib/summaries"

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
  const errors: Array<{ item_id: string; step: string; message: string; plaid?: unknown }> = []
  // Collect every "YYYY-MM" touched by this sync so we can recompute all
  // affected monthly_summaries rows at the end, not just the current month.
  // This matters when Plaid's historical backfill delivers transactions
  // for months in the past.
  const touchedMonths = new Set<string>()

  for (const plaidItem of plaidItems) {
    try {
    // Diagnostic: log item status and any item-level error
    const itemStatus = await plaidClient.itemGet({ access_token: plaidItem.access_token })
    console.log("[plaid/sync] item status", {
      institution: plaidItem.institution_name,
      item_id: plaidItem.item_id,
      available_products: itemStatus.data.item.available_products,
      billed_products: itemStatus.data.item.billed_products,
      products: itemStatus.data.item.products,
      consented_products: (itemStatus.data.item as any).consented_products,
      error: itemStatus.data.item.error,
      update_type: itemStatus.data.item.update_type,
      status_transactions: itemStatus.data.status?.transactions,
      status_last_webhook: itemStatus.data.status?.last_webhook,
      saved_cursor: plaidItem.cursor ? "(present)" : "(none)",
    })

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
      console.log("[plaid/sync] transactionsSync page", {
        institution: plaidItem.institution_name,
        added: added.length,
        modified: modified.length,
        removed: removed.length,
        has_more,
        cursor_changed: cursor !== next_cursor,
      })

      // Process added + modified transactions
      for (const tx of [...added, ...modified]) {
        const merchantKey = (tx.merchant_name ?? tx.name ?? "").toLowerCase()
        // Prefer `detailed` so we can distinguish real transfers (credit
        // card autopay, investment contributions) from peer-to-peer
        // payments (Venmo/Zelle/Cash App) that Plaid lumps under the same
        // `primary`.
        const categoryName = mapPlaidCategory(
          tx.personal_finance_category?.detailed ?? null,
          tx.personal_finance_category?.primary ?? null,
          tx.category?.[0] ?? null,
        )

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
          plaid_category:
            tx.personal_finance_category?.detailed ??
            tx.personal_finance_category?.primary ??
            tx.category?.join(", ") ??
            null,
          category_id: categoryId,
          pending: tx.pending,
        }, { onConflict: "plaid_transaction_id" })

        // Track the month this transaction lives in so we can recompute
        // its monthly summary after the loop.
        if (typeof tx.date === "string") {
          touchedMonths.add(tx.date.slice(0, 7)) // "YYYY-MM"
        }
        totalSynced++
      }

      // Remove deleted transactions
      for (const removed_tx of removed) {
        // Fetch the row's date before deleting so we know which month's
        // summary needs recomputing.
        const { data: existing } = await service
          .from("transactions")
          .select("date")
          .eq("plaid_transaction_id", removed_tx.transaction_id)
          .eq("user_id", userId)
          .maybeSingle()
        if (existing?.date) {
          touchedMonths.add((existing.date as string).slice(0, 7))
        }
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
    } catch (err: any) {
      const plaidError = err?.response?.data
      const message = plaidError?.error_message ?? err?.message ?? String(err)
      console.error("[plaid/sync] item failed", {
        item_id: plaidItem.item_id,
        institution: plaidItem.institution_name,
        message,
        plaid: plaidError,
      })
      errors.push({
        item_id: plaidItem.item_id,
        step: "sync",
        message,
        plaid: plaidError,
      })
      // continue to next item instead of 500-ing the whole request
      continue
    }
  }

  // Always make sure the current month is up to date, even if no rows
  // landed in it this pass (e.g., a historical-only delivery).
  const now = new Date()
  const pad2 = (n: number) => String(n).padStart(2, "0")
  touchedMonths.add(`${now.getFullYear()}-${pad2(now.getMonth() + 1)}`)

  // Recompute every affected month's summary. We run these sequentially
  // because recomputeMonthSummary writes to monthly_summaries and we don't
  // want concurrent upserts racing on the same (user_id, year, month).
  for (const ym of touchedMonths) {
    const [yStr, mStr] = ym.split("-")
    const y = Number(yStr)
    const m = Number(mStr)
    try {
      await recomputeMonthSummary(service as any, userId, y, m)
    } catch (err: any) {
      console.error("[plaid/sync] summary recompute failed", {
        year: y,
        month: m,
        message: err?.message ?? err,
      })
    }
  }

  console.log("[plaid/sync] done", {
    userId,
    synced: totalSynced,
    months: Array.from(touchedMonths),
    errors: errors.length,
  })
  return NextResponse.json({ synced: totalSynced, errors })
}
