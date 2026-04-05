import { NextRequest, NextResponse } from "next/server"
import { createServiceClient } from "@/lib/supabase/server"
import { plaidClient } from "@/lib/plaid"

export async function POST(request: NextRequest) {
  const body = await request.json()
  const { webhook_type, webhook_code, item_id } = body

  // Verify the webhook JWT (Plaid signs all webhooks)
  const verificationHeader = request.headers.get("Plaid-Verification")
  if (!verificationHeader) {
    return NextResponse.json({ error: "Missing verification" }, { status: 401 })
  }
  // Note: Full JWT verification requires Plaid's public key endpoint.
  // In production, verify the JWT using plaidClient.webhookVerificationKeyGet()

  if (webhook_type === "TRANSACTIONS") {
    if (
      webhook_code === "SYNC_UPDATES_AVAILABLE" ||
      webhook_code === "INITIAL_UPDATE" ||
      webhook_code === "HISTORICAL_UPDATE"
    ) {
      // Find the user who owns this item
      const service = createServiceClient()
      const { data: plaidItem } = await service
        .from("plaid_items")
        .select("user_id, item_id")
        .eq("item_id", item_id)
        .single()

      if (plaidItem) {
        // Trigger sync (fire and forget)
        const syncUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/plaid/sync`
        fetch(syncUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ item_id, user_id: plaidItem.user_id }),
        }).catch(() => {})
      }
    }
  }

  return NextResponse.json({ received: true })
}
