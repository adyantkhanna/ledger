"use client"

import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { formatCurrency, monthProgress } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Plus, Pencil, Trash2, TrendingUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Budget, Category } from "@/lib/supabase/types"

interface BudgetsSectionProps {
  year: number
  month: number
}

export function BudgetsSection({ year, month }: BudgetsSectionProps) {
  const supabase = createClient()
  const queryClient = useQueryClient()
  const [showAdd, setShowAdd] = useState(false)
  const [editBudget, setEditBudget] = useState<Budget | null>(null)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState<{ category_id: string | null; monthly_limit: string }>({ category_id: "overall", monthly_limit: "" })

  const { pct: monthPct } = monthProgress(year, month)

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data } = await supabase.from("categories").select("*").order("name")
      return data ?? []
    },
  })

  const { data: budgets = [] } = useQuery({
    queryKey: ["budgets"],
    queryFn: async () => {
      const { data } = await supabase.from("budgets").select("*")
      return (data ?? []) as Budget[]
    },
  })

  const pad = (n: number) => String(n).padStart(2, "0")
  const monthStart = `${year}-${pad(month)}-01`
  const monthEnd = `${year}-${pad(month)}-31`

  const { data: spending = {} } = useQuery({
    queryKey: ["spending-by-category", year, month],
    queryFn: async () => {
      const { data } = await supabase
        .from("transactions")
        .select("amount, category_id, reimbursed_amount")
        .gte("date", monthStart)
        .lte("date", monthEnd)
        .eq("pending", false)
        .gt("amount", 0)
      const map: Record<string, number> = { overall: 0 }
      for (const tx of data ?? []) {
        const net = tx.amount - (tx.reimbursed_amount ?? 0)
        map.overall = (map.overall ?? 0) + net
        if (tx.category_id) {
          map[tx.category_id] = (map[tx.category_id] ?? 0) + net
        }
      }
      return map
    },
  })

  const categoryMap = new Map(categories.map((c) => [c.id, c]))

  async function handleSave() {
    setSaving(true)
    const limit = parseFloat(form.monthly_limit)
    if (isNaN(limit) || limit <= 0) { setSaving(false); return }

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setSaving(false); return }

    const basePayload = {
      category_id: form.category_id === "overall" ? null : form.category_id,
      monthly_limit: limit,
    }

    if (editBudget) {
      await supabase.from("budgets").update(basePayload).eq("id", editBudget.id)
    } else {
      await supabase.from("budgets").insert({ ...basePayload, user_id: user.id })
    }

    queryClient.invalidateQueries({ queryKey: ["budgets"] })
    queryClient.invalidateQueries({ queryKey: ["budget-total"] })
    setShowAdd(false)
    setEditBudget(null)
    setForm({ category_id: "overall", monthly_limit: "" })
    setSaving(false)
  }

  async function handleDelete(id: string) {
    await supabase.from("budgets").delete().eq("id", id)
    queryClient.invalidateQueries({ queryKey: ["budgets"] })
    queryClient.invalidateQueries({ queryKey: ["budget-total"] })
  }

  function openEdit(budget: Budget) {
    setEditBudget(budget)
    setForm({
      category_id: budget.category_id ?? "overall",
      monthly_limit: budget.monthly_limit.toString(),
    })
    setShowAdd(true)
  }

  const totalBudget = budgets.find((b) => !b.category_id)
  const categoryBudgets = budgets.filter((b) => b.category_id)

  return (
    <div className="p-4 space-y-5 max-w-2xl mx-auto">
      {/* Overall budget */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Overall
          </h3>
          <Button
            size="sm"
            variant="ghost"
            className="gap-1 h-7 text-xs"
            onClick={() => {
              setEditBudget(null)
              setForm({ category_id: "overall", monthly_limit: "" })
              setShowAdd(true)
            }}
          >
            <Plus size={12} /> Add budget
          </Button>
        </div>

        {totalBudget ? (
          <BudgetCard
            label="Total monthly"
            icon="💰"
            spent={spending.overall ?? 0}
            limit={totalBudget.monthly_limit}
            monthPct={monthPct}
            onEdit={() => openEdit(totalBudget)}
            onDelete={() => handleDelete(totalBudget.id)}
          />
        ) : (
          <div className="rounded-lg border border-dashed border-border p-6 text-center">
            <p className="text-sm text-muted-foreground">No overall budget set</p>
          </div>
        )}
      </div>

      {/* Category budgets */}
      <div>
        <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">
          By category
        </h3>
        <div className="space-y-2">
          {categoryBudgets.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-6 text-center">
              <p className="text-sm text-muted-foreground">No category budgets yet</p>
            </div>
          ) : (
            categoryBudgets.map((budget) => {
              const cat = categoryMap.get(budget.category_id!)
              return (
                <BudgetCard
                  key={budget.id}
                  label={cat?.name ?? "Unknown"}
                  icon={cat?.icon ?? "📌"}
                  color={cat?.color}
                  spent={spending[budget.category_id!] ?? 0}
                  limit={budget.monthly_limit}
                  monthPct={monthPct}
                  onEdit={() => openEdit(budget)}
                  onDelete={() => handleDelete(budget.id)}
                />
              )
            })
          )}
          <Button
            variant="ghost"
            size="sm"
            className="gap-1 text-xs text-muted-foreground w-full border border-dashed border-border h-9"
            onClick={() => {
              setEditBudget(null)
              setForm({ category_id: categories[0]?.id ?? "", monthly_limit: "" })
              setShowAdd(true)
            }}
          >
            <Plus size={12} /> Add category budget
          </Button>
        </div>
      </div>

      {/* Add/edit dialog */}
      <Dialog open={showAdd} onOpenChange={(open) => { if (!open) { setShowAdd(false); setEditBudget(null) } }}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-sm">
              {editBudget ? "Edit budget" : "Add budget"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                Budget for
              </Label>
              <Select
                value={form.category_id}
                onValueChange={(v) => setForm((f) => ({ ...f, category_id: v }))}
              >
                <SelectTrigger className="bg-background border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  <SelectItem value="overall">Overall (all spending)</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.icon} {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                Monthly limit
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                <Input
                  type="number"
                  step="10"
                  placeholder="500"
                  value={form.monthly_limit}
                  onChange={(e) => setForm((f) => ({ ...f, monthly_limit: e.target.value }))}
                  className="pl-7 bg-background border-border"
                  autoFocus
                />
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <Button
                variant="ghost"
                className="flex-1"
                onClick={() => { setShowAdd(false); setEditBudget(null) }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={saving || !form.monthly_limit}
                className="flex-1 bg-primary hover:bg-primary/90 text-white"
              >
                {saving ? "Saving…" : editBudget ? "Update" : "Create"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}

interface BudgetCardProps {
  label: string
  icon: string
  color?: string
  spent: number
  limit: number
  monthPct: number
  onEdit: () => void
  onDelete: () => void
}

function BudgetCard({ label, icon, color, spent, limit, monthPct, onEdit, onDelete }: BudgetCardProps) {
  const pct = limit > 0 ? spent / limit : 0
  const projected = monthPct > 0 ? spent / monthPct : spent
  const willOver = projected > limit
  const isOver = spent > limit

  return (
    <div className="rounded-lg border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-base">{icon}</span>
          <div>
            <p className="text-sm text-foreground">{label}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatCurrency(spent)} / {formatCurrency(limit)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {willOver && !isOver && (
            <div className="flex items-center gap-1 text-warning">
              <TrendingUp size={11} />
              <span className="text-xs">Trending over</span>
            </div>
          )}
          {isOver && (
            <span className="text-xs text-destructive">Over by {formatCurrency(spent - limit)}</span>
          )}
          <button onClick={onEdit} className="text-muted-foreground hover:text-foreground transition-colors p-1">
            <Pencil size={12} />
          </button>
          <button onClick={onDelete} className="text-muted-foreground hover:text-destructive transition-colors p-1">
            <Trash2 size={12} />
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="space-y-1">
        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all",
              isOver ? "bg-destructive" : pct >= 0.8 ? "bg-warning" : "bg-primary"
            )}
            style={{
              width: `${Math.min(pct * 100, 100)}%`,
              backgroundColor: color && !isOver && pct < 0.8 ? color : undefined,
            }}
          />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-muted-foreground">
            {Math.round(pct * 100)}% used
          </span>
          {willOver && (
            <span className={cn("text-[10px] tabular-nums", isOver ? "text-destructive" : "text-warning")}>
              Projected: {formatCurrency(projected)}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
