"use client"

import { useQuery } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { formatCurrency, formatRelativeDate, monthProgress, formatMonthYear } from "@/lib/format"
import { TransactionRow } from "@/components/transactions/transaction-row"
import { TransactionSheet } from "@/components/transactions/transaction-sheet"
import { useState } from "react"
import { cn } from "@/lib/utils"
import { ArrowRight, Users, TrendingUp, TrendingDown } from "lucide-react"
import Link from "next/link"
import type { Transaction } from "@/lib/supabase/types"

export default function HomePage() {
  const supabase = createClient()
  const [selectedTx, setSelectedTx] = useState<(Transaction & { category?: any; account?: any }) | null>(null)

  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth() + 1
  const monthLabel = formatMonthYear(year, month)
  const { elapsed, total, pct: monthPct } = monthProgress(year, month)

  const pad = (n: number) => String(n).padStart(2, "0")
  const monthStart = `${year}-${pad(month)}-01`
  const today = `${year}-${pad(month)}-${pad(now.getDate())}`

  // Monthly summary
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

  // Overall budget
  const { data: totalBudget } = useQuery<import("@/lib/supabase/types").Budget | null>({
    queryKey: ["budget-total"],
    queryFn: async () => {
      const { data } = await supabase
        .from("budgets")
        .select("*")
        .is("category_id", null)
        .single()
      return data as import("@/lib/supabase/types").Budget | null
    },
  })

  // Recent transactions (last 7).
  // Filter hides orphaned rows from removed plaid_items: transactions.account_id
  // is ON DELETE SET NULL, so after removing an institution the old Plaid rows
  // linger with account_id = null. Manual transactions (plaid_transaction_id
  // null) are exempt so they still show even though they have no account.
  const { data: recentTxs = [] } = useQuery({
    queryKey: ["transactions-recent"],
    queryFn: async () => {
      const { data } = await supabase
        .from("transactions")
        .select(`*, category:categories(name,icon,color), account:accounts(name,mask)`)
        .gte("date", monthStart)
        .lte("date", today)
        .or("account_id.not.is.null,plaid_transaction_id.is.null")
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(7)
      return (data ?? []) as (Transaction & { category?: any; account?: any })[]
    },
  })

  // Pending reimbursements — outgoing group-pay expenses that haven't been
  // fully reimbursed yet. Explicitly excludes credits (amount <= 0) and any
  // row that is itself a linked reimbursement child, because those can never
  // be "owed to you" even if is_group_pay got set on them by mistake.
  const { data: pendingReimbursements = [] } = useQuery({
    queryKey: ["pending-reimbursements"],
    queryFn: async () => {
      const { data } = await supabase
        .from("transactions")
        .select(`*, category:categories(name,icon,color), account:accounts(name,mask)`)
        .eq("is_group_pay", true)
        .gt("amount", 0)
        .is("linked_reimbursement_id", null)
        .or("account_id.not.is.null,plaid_transaction_id.is.null")
        .order("date", { ascending: false })
        .limit(20)
      return (data ?? []).filter(
        (tx: any) => (tx.reimbursed_amount ?? 0) < (tx.expected_reimbursement ?? tx.amount)
      ) as (Transaction & { category?: any; account?: any })[]
    },
  })

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("*").order("name")
      return data ?? []
    },
  })

  const netSpent = summary?.total_net ?? 0
  const budgetLimit = totalBudget?.monthly_limit
  const budgetPct = budgetLimit ? netSpent / budgetLimit : null
  const projectedSpend = monthPct > 0 ? netSpent / monthPct : netSpent
  const willOverBudget = budgetLimit ? projectedSpend > budgetLimit : false

  const pendingTotal = pendingReimbursements.reduce(
    (sum, tx) => sum + ((tx.expected_reimbursement ?? tx.amount) - (tx.reimbursed_amount ?? 0)),
    0
  )

  return (
    <div className="p-4 space-y-5 max-w-2xl mx-auto">
      {/* Month header */}
      <div className="pt-2">
        <p className="text-xs text-muted-foreground uppercase tracking-wider">{monthLabel}</p>
        <div className="flex items-end justify-between mt-1">
          <div>
            <p className="text-4xl font-semibold tabular-nums text-foreground">
              {formatCurrency(netSpent)}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              net spend · day {elapsed} of {total}
            </p>
          </div>
          {budgetLimit && (
            <div className="text-right">
              <p className="text-sm tabular-nums text-muted-foreground">
                of {formatCurrency(budgetLimit)}
              </p>
              <p className={cn("text-xs mt-0.5", willOverBudget ? "text-destructive" : "text-muted-foreground")}>
                {willOverBudget ? (
                  <span className="flex items-center gap-1 justify-end">
                    <TrendingUp size={11} /> projected over
                  </span>
                ) : (
                  <span className="flex items-center gap-1 justify-end">
                    <TrendingDown size={11} /> on track
                  </span>
                )}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Budget progress bar */}
      {budgetPct !== null && (
        <div className="space-y-1.5">
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                budgetPct >= 1 ? "bg-destructive" : budgetPct >= 0.8 ? "bg-warning" : "bg-primary"
              )}
              style={{ width: `${Math.min(budgetPct * 100, 100)}%` }}
            />
          </div>
          {willOverBudget && (
            <p className="text-xs text-destructive">
              Projected: {formatCurrency(projectedSpend)} · over by {formatCurrency(projectedSpend - budgetLimit!)}
            </p>
          )}
        </div>
      )}

      {/* Pending reimbursements */}
      {pendingReimbursements.length > 0 && (
        <div className="rounded-lg border border-warning/30 bg-warning/5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Users size={14} className="text-warning" />
              <span className="text-sm font-medium text-foreground">Pending reimbursements</span>
            </div>
            <span className="text-sm tabular-nums font-medium text-warning">
              +{formatCurrency(pendingTotal)}
            </span>
          </div>
          <div className="divide-y divide-border/50">
            {pendingReimbursements.slice(0, 3).map((tx) => {
              const owed = (tx.expected_reimbursement ?? tx.amount) - (tx.reimbursed_amount ?? 0)
              return (
                <button
                  key={tx.id}
                  onClick={() => setSelectedTx(tx)}
                  className="w-full flex items-center justify-between py-2 text-left hover:opacity-80 transition-opacity"
                >
                  <span className="text-xs text-foreground truncate">
                    {tx.merchant_name ?? tx.description}
                  </span>
                  <span className="text-xs tabular-nums text-warning shrink-0 ml-2">
                    +{formatCurrency(owed)}
                  </span>
                </button>
              )
            })}
          </div>
          {pendingReimbursements.length > 3 && (
            <Link href="/feed?type=group-pay" className="text-xs text-muted-foreground hover:text-foreground transition-colors">
              +{pendingReimbursements.length - 3} more
            </Link>
          )}
        </div>
      )}

      {/* Recent transactions */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Recent
          </span>
          <Link
            href="/feed"
            className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
          >
            View all <ArrowRight size={11} />
          </Link>
        </div>
        <div className="rounded-lg border border-border bg-card overflow-hidden divide-y divide-border/50">
          {recentTxs.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-muted-foreground">
              No transactions yet.{" "}
              <Link href="/settings" className="text-primary underline-offset-4 hover:underline">
                Connect an account
              </Link>
            </div>
          ) : (
            recentTxs.map((tx) => (
              <TransactionRow
                key={tx.id}
                transaction={tx}
                showDate
                onClick={() => setSelectedTx(tx)}
              />
            ))
          )}
        </div>
      </div>

      <TransactionSheet
        transaction={selectedTx}
        categories={categories}
        open={!!selectedTx}
        onClose={() => setSelectedTx(null)}
      />
    </div>
  )
}
