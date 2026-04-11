import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { plaidClient, PLAID_PRODUCTS, PLAID_COUNTRY_CODES } from "@/lib/plaid"
import { CountryCode, Products } from "plaid"

export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  const isHttps = appUrl.startsWith("https://")

  const response = await plaidClient.linkTokenCreate({
    user: { client_user_id: user.id },
    client_name: "Ledger",
    products: PLAID_PRODUCTS,
    country_codes: PLAID_COUNTRY_CODES,
    language: "en",
    webhook: `${appUrl}/api/plaid/webhook`,
    ...(isHttps ? { redirect_uri: `${appUrl}/oauth-return` } : {}),
  })

  return NextResponse.json({ link_token: response.data.link_token })
}
