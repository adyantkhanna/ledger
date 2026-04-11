"use client"

import { useState, useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { formatCurrency, formatMonthYear, monthProgress } from "@/lib/format"
import { SpendingDonut } from "@/components/charts/spending-donut"
import { CumulativeLine } from "@/components/charts/cumulative-line"
import { DailyBars } from "@/components/charts/daily-bars"
import { MonthOverMonth } from "@/components/charts/month-over-month"
import { CalendarHeatmap } from "@/components/charts/calendar-heatmap"
import { GrossNetBar } from "@/components/charts/gross-net-bar"
import { BudgetsSection } from "@/components/budgets/budgets-section"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

type Tab = "overview" | "budgets"

export default function ReportsPage() {
  const supabase = createClient()
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [tab, setTab] = useState<Tab>("overview")

  const pad = (n: number) => String(n).padStart(2, "0")
  const monthStart = `${year}-${pad(month)}-01`
  // new Date(year, month, 0) == last day of the target month. Using a literal
  // "-31" here silently breaks the transactions query on months with fewer
  // days (Feb/Apr/Jun/Sep/Nov) because Postgres rejects dates like 2026-04-31.
  const daysInMonth = new Date(year, month, 0).getDate()
  const monthEnd = `${year}-${pad(month)}-${pad(daysInMonth)}`
  const { elapsed, total, pct: monthPct } = monthProgress(year, month)

  function prevMonth() {
    if (month === 1) { setMonth(12); setYear(y => y - 1) }
    else setMonth(m => m - 1)
  }
  function nextMonth() {
    const isCurrentOrFuture =
      year > now.getFullYear() ||
      (year === now.getFullYear() && month >= now.getMonth() + 1)
    if (isCurrentOrFuture) return
    if (month === 12) { setMonth(1); setYear(y => y + 1) }
    else setMonth(m => m + 1)
  }

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1

  type TxPartial = Pick<
    import("@/lib/supabase/types").Transaction,
    "date" | "amount" | "category_id" | "reimbursed_amount" | "is_group_pay" | "linked_reimbursement_id"
  >
  type SummaryRow = { year: number; month: number; total_net: number }

  // Load categories
  const { data: categories = [] } = useQuery<import("@/lib/supabase/types").Category[]>({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("*")
      return (data ?? []) as import("@/lib/supabase/types").Category[]
    },
  })

  // Monthly summary (pre-computed)
  const { data: summary } = useQuery<import("@/lib/supabase/types").MonthlySummary | null>({
    queryKey: ["summary", year, month],
    queryFn: async () => {
      const { data } = await supabase
        .from("monthly_summaries")
        .select("*")
        .eq("year", year)
        .eq("month", month)
        .single()
      return data as import("@/lib/supabase/types").MonthlySummary | null
    },
  })

  // Raw transactions for this month. Filter hides orphaned rows from
  // removed plaid_items; manual transactions (plaid_transaction_id null)
  // are exempt.
  const { data: transactions = [] } = useQuery<TxPartial[]>({
    queryKey: ["transactions", monthStart, monthEnd],
    queryFn: async () => {
      const { data } = await supabase
        .from("transactions")
        .select("date, amount, category_id, reimbursed_amount, is_group_pay, linked_reimbursement_id")
        .gte("date", monthStart)
        .lte("date", monthEnd)
        .eq("pending", false)
        .or("account_id.not.is.null,plaid_transaction_id.is.null")
        .order("date")
      return (data ?? []) as TxPartial[]
    },
  })

  // Last 6 months summaries for MoM
  const { data: momData = [] } = useQuery<{ label: string; amount: number }[]>({
    queryKey: ["summaries-mom", year, month],
    queryFn: async () => {
      const months = []
      let y = year, m = month
      for (let i = 0; i < 6; i++) {
        months.push({ year: y, month: m })
        m--
        if (m === 0) { m = 12; y-- }
      }
      months.reverse()
      const { data } = await supabase
        .from("monthly_summaries")
        .select("year, month, total_net")
        .in("year", [...new Set(months.map(x => x.year))])
        .order("year").order("month")
      const rows = (data ?? []) as SummaryRow[]
      return months.map(({ year: y, month: m }) => {
        const found = rows.find(d => d.year === y && d.month === m)
        const label = new Date(y, m - 1).toLocaleDateString("en-US", { month: "short" })
        return { label, amount: found?.total_net ?? 0 }
      })
    },
  })

  // Budget for projection
  const { data: totalBudget } = useQuery<import("@/lib/supabase/types").Budget | null>({
    queryKey: ["budget-total"],
    queryFn: async () => {
      const { data } = await supabase.from("budgets").select("*").is("category_id", null).single()
      return data as import("@/lib/supabase/types").Budget | null
    },
  })

  // Derived chart data
  const categoryMap = useMemo(() =>
    new Map(categories.map(c => [c.id, c])),
    [categories]
  )
  // Transfers category is excluded from daily/cumulative so frontend charts
  // match the backend `monthly_summaries.total_net`, which also skips it.
  const transferCategoryId = useMemo(
    () => categories.find((c) => c.name === "Transfers")?.id ?? null,
    [categories]
  )

  const donutData = useMemo(() => {
    if (!summary?.category_breakdown) return []
    const breakdown = summary.category_breakdown as Record<string, number>
    // Aggregate by resolved name so that any stale category_ids in the
    // summary (e.g. from before defaults were seeded or after a category
    // rename) all collapse into a single "Other" slice instead of
    // producing duplicate-keyed chart entries.
    const grouped = new Map<
      string,
      { name: string; value: number; color: string; icon: string }
    >()
    for (const [catId, amount] of Object.entries(breakdown)) {
      const cat = categoryMap.get(catId)
      const name = cat?.name ?? "Other"
      const existing = grouped.get(name)
      if (existing) {
        existing.value += amount
      } else {
        grouped.set(name, {
          name,
          value: amount,
          color: cat?.color ?? "#6b6b6b",
          icon: cat?.icon ?? "📌",
        })
      }
    }
    return Array.from(grouped.values())
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value)
  }, [summary, categoryMap])

  // Shared predicate for what counts as "spend" in the charts below.
  // Mirrors the logic in lib/summaries.ts so the cumulative/daily charts
  // match the headline net-spend number and the category donut.
  const isSpendRow = (tx: TxPartial) =>
    tx.amount > 0 &&
    !tx.linked_reimbursement_id &&
    tx.category_id !== transferCategoryId

  const dailyData = useMemo(() => {
    const dailyMap: Record<number, number> = {}
    for (const tx of transactions) {
      if (!isSpendRow(tx)) continue
      const day = new Date(tx.date + "T00:00:00").getDate()
      const net = tx.amount - (tx.reimbursed_amount ?? 0)
      dailyMap[day] = (dailyMap[day] ?? 0) + net
    }
    return Array.from({ length: daysInMonth }, (_, i) => ({
      day: i + 1,
      amount: dailyMap[i + 1] ?? 0,
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, daysInMonth, transferCategoryId])

  const cumulativeData = useMemo(() => {
    const budgetLimit = totalBudget?.monthly_limit ?? 0
    let running = 0
    const result = []
    for (let d = 1; d <= daysInMonth; d++) {
      const dayTx = transactions.filter(
        (tx) =>
          isSpendRow(tx) &&
          new Date(tx.date + "T00:00:00").getDate() === d
      )
      running += dayTx.reduce(
        (s, tx) => s + tx.amount - (tx.reimbursed_amount ?? 0),
        0
      )
      const pastDay = isCurrentMonth ? d <= elapsed : true
      result.push({
        day: d,
        actual: pastDay ? running : (undefined as unknown as number),
        pace: budgetLimit ? (budgetLimit / daysInMonth) * d : 0,
      })
    }
    return result
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactions, totalBudget, daysInMonth, elapsed, isCurrentMonth, transferCategoryId])

  const grossReimbursed = transactions
    .filter(t => t.is_group_pay && t.amount > 0)
    .reduce((s, t) => s + (t.reimbursed_amount ?? 0), 0)

  return (
    <div className="flex flex-col h-full">
      {/* Month navigator + tabs */}
      <div className="sticky top-0 z-20 bg-background border-b border-border">
        <div className="flex items-center justify-between px-4 py-3">
          <button onClick={prevMonth} className="text-muted-foreground hover:text-foreground transition-colors p-1">
            <ChevronLeft size={18} />
          </button>
          <span className="text-sm font-medium text-foreground">
            {formatMonthYear(year, month)}
          </span>
          <button
            onClick={nextMonth}
            disabled={isCurrentMonth}
            className="text-muted-foreground hover:text-foreground disabled:opacity-30 transition-colors p-1"
          >
            <ChevronRight size={18} />
          </button>
        </div>
        <div className="px-4 pb-3 flex gap-1">
          {(["overview", "budgets"] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn(
                "px-4 py-1.5 rounded-md text-xs transition-colors capitalize",
                tab === t
                  ? "bg-primary text-white"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent"
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {tab === "overview" ? (
          <div className="p-4 space-y-6 max-w-2xl mx-auto">
            {/* Summary line */}
            <div className="flex items-baseline gap-4">
              <div>
                <p className="text-2xl font-semibold tabular-nums">
                  {formatCurrency(summary?.total_net ?? 0)}
                </p>
                <p className="text-xs text-muted-foreground">net spend</p>
              </div>
              {summary?.total_income ? (
                <div className="text-success">
                  <p className="text-sm tabular-nums">+{formatCurrency(summary.total_income)}</p>
                  <p className="text-xs text-muted-foreground">income</p>
                </div>
              ) : null}
            </div>

            {/* Cumulative spend */}
            <Section title="Cumulative spend">
              <CumulativeLine data={cumulativeData} budget={totalBudget?.monthly_limit} />
            </Section>

            {/* Category breakdown */}
            <Section title="By category">
              <SpendingDonut data={donutData} total={summary?.total_net ?? 0} />
            </Section>

            {/* Daily spend */}
            <Section title="Daily spend">
              <DailyBars data={dailyData} />
            </Section>

            {/* Month over month */}
            <Section title="6-month trend">
              <MonthOverMonth data={momData} />
            </Section>

            {/* Calendar heatmap */}
            <Section title="Spending calendar">
              <CalendarHeatmap
                year={year}
                month={month}
                dailyData={Object.fromEntries(
                  dailyData.map(d => [String(d.day), d.amount])
                )}
              />
            </Section>

            {/* Gross vs net */}
            <Section title="Gross vs. net">
              <GrossNetBar
                gross={summary?.total_gross ?? 0}
                net={summary?.total_net ?? 0}
                reimbursed={grossReimbursed}
              />
            </Section>
          </div>
        ) : (
          <BudgetsSection year={year} month={month} />
        )}
      </div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">{title}</h3>
      <div className="rounded-lg border border-border bg-card p-4">{children}</div>
    </div>
  )
}
