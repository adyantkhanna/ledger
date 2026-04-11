"use client"

import { useState, useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { TransactionRow } from "@/components/transactions/transaction-row"
import { TransactionSheet } from "@/components/transactions/transaction-sheet"
import { formatRelativeDate, formatCurrency } from "@/lib/format"
import { Search, SlidersHorizontal, X, RefreshCw } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import type { Transaction, Category } from "@/lib/supabase/types"

type DatePreset = "today" | "week" | "month" | "last-month" | "3months"
type TxType = "all" | "spending" | "income" | "group-pay"

const DATE_PRESETS: { label: string; value: DatePreset }[] = [
  { label: "Today", value: "today" },
  { label: "This week", value: "week" },
  { label: "This month", value: "month" },
  { label: "Last month", value: "last-month" },
  { label: "3 months", value: "3months" },
]

function getDateRange(preset: DatePreset): { from: string; to: string } {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, "0")
  const fmt = (d: Date) =>
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

  const today = fmt(now)

  if (preset === "today") return { from: today, to: today }
  if (preset === "week") {
    const d = new Date(now)
    d.setDate(d.getDate() - 7)
    return { from: fmt(d), to: today }
  }
  if (preset === "month") {
    return {
      from: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`,
      to: today,
    }
  }
  if (preset === "last-month") {
    const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const lme = new Date(now.getFullYear(), now.getMonth(), 0)
    return { from: fmt(lm), to: fmt(lme) }
  }
  // 3 months
  const d = new Date(now)
  d.setMonth(d.getMonth() - 3)
  return { from: fmt(d), to: today }
}

export default function FeedPage() {
  const supabase = createClient()

  const [search, setSearch] = useState("")
  const [datePreset, setDatePreset] = useState<DatePreset>("month")
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [txType, setTxType] = useState<TxType>("all")
  const [showFilters, setShowFilters] = useState(false)
  const [selectedTx, setSelectedTx] = useState<(Transaction & { category?: any; account?: any }) | null>(null)
  const [syncing, setSyncing] = useState(false)

  const { from, to } = getDateRange(datePreset)

  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("*").order("name")
      return (data ?? []) as Category[]
    },
  })

  // Filter hides orphaned rows from removed plaid_items (account_id is null
  // but plaid_transaction_id is still set). Manual transactions are exempt.
  const { data: transactions = [], refetch } = useQuery({
    queryKey: ["transactions", from, to],
    queryFn: async () => {
      const { data } = await supabase
        .from("transactions")
        .select(`
          *,
          category:categories(name, icon, color),
          account:accounts(name, mask)
        `)
        .gte("date", from)
        .lte("date", to)
        .or("account_id.not.is.null,plaid_transaction_id.is.null")
        .order("date", { ascending: false })
        .order("created_at", { ascending: false })
      return (data ?? []) as (Transaction & { category?: any; account?: any })[]
    },
  })

  // Client-side filtering
  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      if (search) {
        const q = search.toLowerCase()
        const name = (tx.merchant_name ?? tx.description ?? "").toLowerCase()
        const cat = (tx.category?.name ?? "").toLowerCase()
        if (!name.includes(q) && !cat.includes(q) && !(tx.notes ?? "").toLowerCase().includes(q)) {
          return false
        }
      }
      if (selectedCategories.length > 0 && !selectedCategories.includes(tx.category_id ?? "")) return false
      if (txType === "spending" && tx.amount <= 0) return false
      if (txType === "income" && tx.amount >= 0) return false
      if (txType === "group-pay" && !tx.is_group_pay) return false
      return true
    })
  }, [transactions, search, selectedCategories, txType])

  // Group by date
  const grouped = useMemo(() => {
    const groups = new Map<string, typeof filtered>()
    for (const tx of filtered) {
      const key = tx.date
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key)!.push(tx)
    }
    return Array.from(groups.entries())
  }, [filtered])

  const activeFilterCount =
    (selectedCategories.length > 0 ? 1 : 0) +
    (txType !== "all" ? 1 : 0)

  async function handleSync() {
    setSyncing(true)
    await fetch("/api/plaid/sync", { method: "POST" })
    await refetch()
    setSyncing(false)
  }

  return (
    <div className="flex flex-col h-full">
      {/* Search + filter bar */}
      <div className="sticky top-0 z-20 bg-background border-b border-border">
        <div className="px-4 py-3 flex items-center gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search transactions…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-8 text-sm bg-muted/50 border-border"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              >
                <X size={12} />
              </button>
            )}
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={cn(
              "flex items-center gap-1.5 px-3 h-8 rounded-md border text-xs transition-colors",
              showFilters || activeFilterCount > 0
                ? "border-primary text-primary bg-primary/10"
                : "border-border text-muted-foreground hover:text-foreground"
            )}
          >
            <SlidersHorizontal size={12} />
            Filters
            {activeFilterCount > 0 && (
              <span className="w-4 h-4 rounded-full bg-primary text-white text-[10px] flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
          <button
            onClick={handleSync}
            className="text-muted-foreground hover:text-foreground transition-colors p-1"
            disabled={syncing}
            title="Sync transactions"
          >
            <RefreshCw size={15} className={syncing ? "animate-spin" : ""} />
          </button>
        </div>

        {/* Date presets */}
        <div className="px-4 pb-3 flex gap-1.5 overflow-x-auto scrollbar-none">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.value}
              onClick={() => setDatePreset(p.value)}
              className={cn(
                "shrink-0 px-3 py-1 rounded-full text-xs border transition-colors",
                datePreset === p.value
                  ? "bg-primary border-primary text-white"
                  : "border-border text-muted-foreground hover:text-foreground"
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Expanded filters */}
        {showFilters && (
          <div className="px-4 pb-3 space-y-3 border-t border-border pt-3">
            {/* Type filter */}
            <div className="flex gap-1.5 flex-wrap">
              {(["all", "spending", "income", "group-pay"] as TxType[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTxType(t)}
                  className={cn(
                    "px-3 py-1 rounded-full text-xs border transition-colors capitalize",
                    txType === t
                      ? "bg-primary border-primary text-white"
                      : "border-border text-muted-foreground hover:text-foreground"
                  )}
                >
                  {t.replace("-", " ")}
                </button>
              ))}
            </div>
            {/* Category filter */}
            <div className="flex gap-1.5 flex-wrap">
              {categories.map((cat) => {
                const selected = selectedCategories.includes(cat.id)
                return (
                  <button
                    key={cat.id}
                    onClick={() =>
                      setSelectedCategories((prev) =>
                        selected ? prev.filter((id) => id !== cat.id) : [...prev, cat.id]
                      )
                    }
                    className={cn(
                      "px-3 py-1 rounded-full text-xs border transition-colors",
                      selected
                        ? "border-primary text-primary bg-primary/10"
                        : "border-border text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {cat.icon} {cat.name}
                  </button>
                )
              })}
            </div>
            {activeFilterCount > 0 && (
              <button
                onClick={() => { setSelectedCategories([]); setTxType("all") }}
                className="text-xs text-muted-foreground underline-offset-4 hover:underline"
              >
                Clear all filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Results summary */}
      <div className="px-4 py-2 text-xs text-muted-foreground border-b border-border flex items-center justify-between">
        <span>{filtered.length} transactions</span>
        <span className="tabular-nums">
          {formatCurrency(filtered.filter(t => t.amount > 0).reduce((sum, t) => sum + t.amount, 0))} spent
        </span>
      </div>

      {/* Transaction list */}
      <div className="flex-1 overflow-y-auto">
        {grouped.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-muted-foreground gap-2">
            <Search size={32} strokeWidth={1} />
            <p className="text-sm">No transactions found</p>
          </div>
        ) : (
          grouped.map(([date, txs]) => (
            <div key={date}>
              <div className="sticky top-0 z-10 px-4 py-2 bg-background/95 backdrop-blur-sm border-b border-border">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    {formatRelativeDate(date)}
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {formatCurrency(txs.filter(t => t.amount > 0).reduce((s, t) => s + t.amount, 0))}
                  </span>
                </div>
              </div>
              <div className="divide-y divide-border/50">
                {txs.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    onClick={() => setSelectedTx(tx)}
                  />
                ))}
              </div>
            </div>
          ))
        )}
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
