import { NextRequest, NextResponse } from "next/server"
import { createClient, createServiceClient } from "@/lib/supabase/server"
import { plaidClient } from "@/lib/plaid"

export async function POST(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { public_token, institution } = await request.json()

  // Exchange public token for access token
  const exchangeResponse = await plaidClient.itemPublicTokenExchange({ public_token })
  const { access_token, item_id } = exchangeResponse.data

  // Dedup guard: if the user already has an item for this institution,
  // revoke it in Plaid and remove it locally before storing the new one.
  // Without this, re-linking the same bank creates a second `plaid_items`
  // row with a different Plaid item_id, which in turn produces duplicate
  // transactions on next sync (each item yields its own plaid_transaction_id
  // for the same real-world transaction).
  const service = createServiceClient()
  if (institution?.institution_id) {
    const { data: existing } = await service
      .from("plaid_items")
      .select("id, access_token")
      .eq("user_id", user.id)
      .eq("institution_id", institution.institution_id)

    for (const old of existing ?? []) {
      // Best-effort revoke in Plaid. Ignore errors so a stuck/expired
      // access token doesn't block the new connection.
      try {
        await plaidClient.itemRemove({ access_token: old.access_token })
      } catch (err) {
        console.warn("[exchange-token] itemRemove failed, continuing", err)
      }

      // `transactions.account_id` uses ON DELETE SET NULL, so just deleting
      // the plaid_item would leave its transactions as orphans (account_id
      // null, plaid_transaction_id still set). Clean them up explicitly.
      const { data: oldAccounts } = await service
        .from("accounts")
        .select("id")
        .eq("plaid_item_id", old.id)
      const oldAccountIds = (oldAccounts ?? []).map((a: { id: string }) => a.id)
      if (oldAccountIds.length > 0) {
        await service
          .from("transactions")
          .delete()
          .eq("user_id", user.id)
          .in("account_id", oldAccountIds)
      }

      // Delete the old plaid_item (cascades to accounts).
      await service.from("plaid_items").delete().eq("id", old.id)
    }
  }

  // Store the new item
  const { error } = await supabase.from("plaid_items").insert({
    user_id: user.id,
    access_token,
    item_id,
    institution_name: institution?.name ?? null,
    institution_id: institution?.institution_id ?? null,
  })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Trigger initial sync in background
  const syncUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/plaid/sync`
  fetch(syncUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ item_id, user_id: user.id }),
  }).catch(() => {}) // fire and forget

  return NextResponse.json({ success: true })
}
