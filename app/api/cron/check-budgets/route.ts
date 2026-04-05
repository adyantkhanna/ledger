import { NextRequest, NextResponse } from "next/server"
import { createServiceClient } from "@/lib/supabase/server"
import { sendPushNotification } from "@/lib/push"
import { formatCurrency } from "@/lib/format"

// Called nightly by Vercel Cron: 0 21 * * *  (9pm)
export async function GET(request: NextRequest) {
  // Protect the cron endpoint
  const authHeader = request.headers.get("authorization")
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const service = createServiceClient()
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  const monthKey = `${year}-${String(month).padStart(2, "0")}`

  // Get all budgets with their users
  const { data: budgetsRaw } = await service
    .from("budgets")
    .select("*")

  const budgets = (budgetsRaw ?? []) as import("@/lib/supabase/types").Budget[]

  if (!budgets.length) return NextResponse.json({ checked: 0 })

  const daysInMonth = new Date(year, month, 0).getDate()
  const daysPassed = now.getDate()
  const monthFraction = daysPassed / daysInMonth

  let notificationsSent = 0

  for (const budget of budgets) {
    const userId = budget.user_id

    // Get spending for this budget's scope
    let query = service
      .from("transactions")
      .select("amount, reimbursed_amount")
      .eq("user_id", userId)
      .eq("pending", false)
      .gt("amount", 0)
      .gte("date", `${year}-${String(month).padStart(2, "0")}-01`)

    if (budget.category_id) {
      query = query.eq("category_id", budget.category_id)
    }

    const { data: txs } = await query
    const spent = txs?.reduce((s: number, t: { amount: number; reimbursed_amount: number | null }) => s + t.amount - (t.reimbursed_amount ?? 0), 0) ?? 0

    // Check projected spend at end of month
    const projected = monthFraction > 0 ? spent / monthFraction : spent
    const pct = budget.monthly_limit > 0 ? spent / budget.monthly_limit : 0
    const projectedPct = budget.monthly_limit > 0 ? projected / budget.monthly_limit : 0

    const thresholdsToCheck = [
      { pct: 1.0, label: 100 },
      { pct: 0.8, label: 80 },
    ]

    for (const { pct: threshold, label } of thresholdsToCheck) {
      if (pct < threshold && projectedPct < threshold) continue

      // Check if already fired
      const { data: existing } = await service
        .from("budget_alerts")
        .select("id")
        .eq("budget_id", budget.id)
        .eq("month", monthKey)
        .eq("threshold_pct", label)
        .single()

      if (existing) continue

      // Get push subscriptions for this user
      const { data: subs } = await service
        .from("push_subscriptions")
        .select("endpoint, p256dh, auth")
        .eq("user_id", userId)

      if (!subs?.length) continue

      const isOver = pct >= 1.0
      const isProjected = !isOver && projectedPct >= threshold

      const title = isOver
        ? `Budget exceeded${budget.category_id ? " · " + budget.category_id : ""}`
        : `Budget alert${budget.category_id ? "" : ""}`

      const body = isOver
        ? `You've spent ${formatCurrency(spent)} — ${formatCurrency(spent - budget.monthly_limit)} over your ${formatCurrency(budget.monthly_limit)} limit.`
        : `Projected to hit ${Math.round(projectedPct * 100)}% of your ${formatCurrency(budget.monthly_limit)} budget by month end.`

      for (const sub of subs) {
        try {
          await sendPushNotification(sub, { title, body, url: "/reports" })
          notificationsSent++
        } catch (err) {
          // Subscription may be expired — delete it
          await service
            .from("push_subscriptions")
            .delete()
            .eq("endpoint", sub.endpoint)
        }
      }

      // Record that this alert fired
      await service.from("budget_alerts").upsert({
        user_id: userId,
        budget_id: budget.id,
        month: monthKey,
        threshold_pct: label,
        fired_at: now.toISOString(),
      }, { onConflict: "budget_id,month,threshold_pct" })
    }
  }

  return NextResponse.json({ checked: budgets.length, notificationsSent })
}
