import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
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

  // Store in Supabase
  const { error } = await supabase.from("plaid_items").upsert({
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
