"use client"

import { useEffect, useMemo, useState } from "react"
import { type Transaction, type Category } from "@/lib/supabase/types"
import { formatCurrency, formatDate } from "@/lib/format"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { cn } from "@/lib/utils"
import { Link2, Link2Off, X } from "lucide-react"

type TxWithRefs = Transaction & {
  category?: { name: string; icon: string; color: string } | null
  account?: { name: string; mask: string | null } | null
}

interface TransactionSheetProps {
  transaction: TxWithRefs | null
  categories: Category[]
  open: boolean
  onClose: () => void
}

// Candidate parent group-pay transactions the current credit could reimburse
type CandidateParent = Pick<
  Transaction,
  | "id"
  | "date"
  | "amount"
  | "merchant_name"
  | "description"
  | "expected_reimbursement"
  | "reimbursed_amount"
>

function monthKey(dateStr: string) {
  // dateStr is "YYYY-MM-DD"
  const [y, m] = dateStr.split("-").map(Number)
  return { year: y, month: m }
}

async function recomputeMonths(months: Array<{ year: number; month: number }>) {
  // Deduplicate
  const seen = new Set<string>()
  const unique = months.filter((m) => {
    const k = `${m.year}-${m.month}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  await Promise.all(
    unique.map((m) =>
      fetch("/api/summaries/recompute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(m),
      }).catch(() => {})
    )
  )
}

export function TransactionSheet({ transaction: tx, categories, open, onClose }: TransactionSheetProps) {
  const queryClient = useQueryClient()
  const supabase = useMemo(() => createClient(), [])
  const [saving, setSaving] = useState(false)
  const [categoryId, setCategoryId] = useState<string | null>(tx?.category_id ?? null)
  const [notes, setNotes] = useState(tx?.notes ?? "")
  const [isGroupPay, setIsGroupPay] = useState(tx?.is_group_pay ?? false)
  const [expectedReimbursement, setExpectedReimbursement] = useState(
    tx?.expected_reimbursement?.toString() ?? ""
  )
  const [linkedParentId, setLinkedParentId] = useState<string | null>(
    tx?.linked_reimbursement_id ?? null
  )

  // Reset form state whenever a different transaction is opened.
  // Without this, useState initializers (which only run on first mount) keep
  // the previous transaction's values and Save overwrites the new one.
  useEffect(() => {
    setCategoryId(tx?.category_id ?? null)
    setNotes(tx?.notes ?? "")
    setIsGroupPay(tx?.is_group_pay ?? false)
    setExpectedReimbursement(tx?.expected_reimbursement?.toString() ?? "")
    setLinkedParentId(tx?.linked_reimbursement_id ?? null)
  }, [tx?.id])

  const isCredit = tx ? tx.amount < 0 : false
  const isParent = tx ? tx.is_group_pay && tx.amount > 0 : false

  // Candidate group-pay parents for a credit to link against.
  // Includes any open (unfulfilled) group-pay expense, plus — if the current
  // tx is already linked — whichever parent it's linked to (even if closed).
  const { data: candidateParents = [] } = useQuery<CandidateParent[]>({
    queryKey: ["candidate-parents", tx?.user_id, tx?.linked_reimbursement_id],
    enabled: Boolean(tx && isCredit),
    queryFn: async () => {
      const { data } = await supabase
        .from("transactions")
        .select(
          "id, date, amount, merchant_name, description, expected_reimbursement, reimbursed_amount, linked_reimbursement_id"
        )
        .eq("is_group_pay", true)
        .gt("amount", 0)
        .order("date", { ascending: false })
        .limit(100)

      const rows = (data ?? []) as (CandidateParent & {
        linked_reimbursement_id: string | null
      })[]
      // Keep: open parents, or the one we're already linked to
      return rows.filter((r) => {
        if (r.id === tx?.linked_reimbursement_id) return true
        const expected = r.expected_reimbursement ?? r.amount
        return (r.reimbursed_amount ?? 0) < expected
      })
    },
  })

  // Linked children when viewing a parent — shown with running total + unlink.
  const { data: linkedChildren = [], refetch: refetchChildren } = useQuery<TxWithRefs[]>({
    queryKey: ["linked-children", tx?.id],
    enabled: Boolean(tx && isParent),
    queryFn: async () => {
      const { data } = await supabase
        .from("transactions")
        .select(
          `id, user_id, date, amount, merchant_name, description, account_id, linked_reimbursement_id,
           account:accounts(name, mask)`
        )
        .eq("linked_reimbursement_id", tx!.id)
        .order("date", { ascending: false })
      return (data ?? []) as unknown as TxWithRefs[]
    },
  })

  if (!tx) return null

  const receivedSoFar = linkedChildren.reduce((s, c) => s + Math.abs(c.amount), 0)
  const expectedAmount =
    (tx.expected_reimbursement ?? tx.amount) ?? 0
  const stillOwed = Math.max(expectedAmount - receivedSoFar, 0)

  async function handleUnlinkChild(child: TxWithRefs) {
    if (!tx) return
    await supabase
      .from("transactions")
      .update({ linked_reimbursement_id: null })
      .eq("id", child.id)

    // Trigger updates parent.reimbursed_amount, but monthly_summaries is not
    // auto-maintained — recompute both affected months.
    await recomputeMonths([monthKey(tx.date), monthKey(child.date)])

    await refetchChildren()
    queryClient.invalidateQueries({ queryKey: ["transactions"] })
    queryClient.invalidateQueries({ queryKey: ["summary"] })
    queryClient.invalidateQueries({ queryKey: ["pending-reimbursements"] })
  }

  async function handleSave() {
    if (!tx) return
    setSaving(true)

    const prevLinkedParentId = tx.linked_reimbursement_id ?? null
    const prevCategoryId = tx.category_id ?? null

    const updates: Partial<Transaction> = {
      category_id: categoryId,
      notes: notes || null,
      is_group_pay: isGroupPay,
      expected_reimbursement:
        isGroupPay && expectedReimbursement ? parseFloat(expectedReimbursement) : null,
    }
    // Only writable for credits — stays unchanged otherwise
    if (isCredit) {
      updates.linked_reimbursement_id = linkedParentId
    }

    await supabase.from("transactions").update(updates).eq("id", tx.id)

    // Save merchant → category rule, but only when the user actually picked a
    // (different) category. Previously this fired on every save, polluting
    // rules with unchanged values.
    if (categoryId && categoryId !== prevCategoryId && tx.merchant_name) {
      await supabase
        .from("merchant_category_rules")
        .upsert(
          {
            user_id: tx.user_id,
            merchant_name: tx.merchant_name,
            category_id: categoryId,
          },
          { onConflict: "user_id,merchant_name" }
        )
    }

    // Recompute any monthly summaries affected by a link change.
    const monthsToRecompute: Array<{ year: number; month: number }> = [
      monthKey(tx.date),
    ]
    if (isCredit && linkedParentId !== prevLinkedParentId) {
      // New parent's month (if linked)
      const newParent = candidateParents.find((p) => p.id === linkedParentId)
      if (newParent) monthsToRecompute.push(monthKey(newParent.date))
      // Old parent's month (if previously linked)
      if (prevLinkedParentId) {
        const { data: oldParent } = await supabase
          .from("transactions")
          .select("date")
          .eq("id", prevLinkedParentId)
          .single()
        if (oldParent?.date) monthsToRecompute.push(monthKey(oldParent.date))
      }
    }
    await recomputeMonths(monthsToRecompute)

    queryClient.invalidateQueries({ queryKey: ["transactions"] })
    queryClient.invalidateQueries({ queryKey: ["summary"] })
    queryClient.invalidateQueries({ queryKey: ["pending-reimbursements"] })
    queryClient.invalidateQueries({ queryKey: ["candidate-parents"] })
    queryClient.invalidateQueries({ queryKey: ["linked-children"] })
    setSaving(false)
    onClose()
  }

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent
        side="bottom"
        className="bg-card border-t border-border rounded-t-xl max-h-[85vh] overflow-y-auto"
      >
        <SheetHeader className="px-5 pt-5 pb-4 pr-14 border-b border-border">
          <SheetTitle className="text-left">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-base font-medium text-foreground truncate">
                  {tx.merchant_name ?? tx.description ?? "Transaction"}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {formatDate(tx.date)}
                  {tx.account && ` · ···${tx.account.mask}`}
                </p>
              </div>
              <span
                className={cn(
                  "text-lg font-semibold tabular-nums shrink-0",
                  isCredit ? "text-success" : "text-foreground"
                )}
              >
                {isCredit ? "+" : "−"}
                {formatCurrency(Math.abs(tx.amount))}
              </span>
            </div>
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-5 px-5 pt-5 pb-6">
          {/* Category */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              Category
            </Label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setCategoryId(cat.id)}
                  className={cn(
                    "flex items-center gap-2 px-3 py-2 rounded-md border text-xs transition-colors text-left",
                    categoryId === cat.id
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:border-border/80 hover:text-foreground"
                  )}
                >
                  <span>{cat.icon}</span>
                  <span className="truncate">{cat.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label htmlFor="notes" className="text-xs text-muted-foreground uppercase tracking-wider">
              Notes
            </Label>
            <Input
              id="notes"
              placeholder="Add a note…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="bg-background border-border"
            />
          </div>

          {/* Group pay (parents only) */}
          {!isCredit && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                  Group pay
                </Label>
                <button
                  onClick={() => {
                    if (isGroupPay && linkedChildren.length > 0) {
                      // Don't allow turning it off while children are linked
                      return
                    }
                    setIsGroupPay(!isGroupPay)
                  }}
                  disabled={isGroupPay && linkedChildren.length > 0}
                  title={
                    isGroupPay && linkedChildren.length > 0
                      ? "Unlink all reimbursements before turning off"
                      : undefined
                  }
                  className={cn(
                    "relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors disabled:opacity-50",
                    isGroupPay ? "bg-primary" : "bg-muted"
                  )}
                >
                  <span
                    className={cn(
                      "pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-lg transition-transform",
                      isGroupPay ? "translate-x-4" : "translate-x-0"
                    )}
                  />
                </button>
              </div>
              {isGroupPay && (
                <div className="space-y-2">
                  <Label htmlFor="reimburse" className="text-xs text-muted-foreground">
                    Expected reimbursement
                  </Label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">$</span>
                    <Input
                      id="reimburse"
                      type="number"
                      step="0.01"
                      placeholder="0.00"
                      value={expectedReimbursement}
                      onChange={(e) => setExpectedReimbursement(e.target.value)}
                      className="pl-7 bg-background border-border"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Reimbursements received (parents only, when group pay is on) */}
          {isParent && isGroupPay && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                  Reimbursements received
                </Label>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {formatCurrency(receivedSoFar)} of {formatCurrency(expectedAmount)}
                </span>
              </div>
              {linkedChildren.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">
                  None linked yet. Open an incoming transaction and link it here.
                </p>
              ) : (
                <div className="rounded-md border border-border bg-background divide-y divide-border/50">
                  {linkedChildren.map((child) => (
                    <div
                      key={child.id}
                      className="flex items-center justify-between px-3 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-foreground truncate">
                          {child.merchant_name ?? child.description ?? "Payment"}
                        </p>
                        <p className="text-muted-foreground">
                          {formatDate(child.date)}
                          {child.account?.mask ? ` · ···${child.account.mask}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="tabular-nums text-success">
                          +{formatCurrency(Math.abs(child.amount))}
                        </span>
                        <button
                          onClick={() => handleUnlinkChild(child)}
                          className="text-muted-foreground hover:text-destructive transition-colors p-1"
                          title="Unlink"
                        >
                          <Link2Off size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {stillOwed > 0 && linkedChildren.length > 0 && (
                <p className="text-xs text-warning tabular-nums">
                  {formatCurrency(stillOwed)} still owed
                </p>
              )}
              {stillOwed === 0 && linkedChildren.length > 0 && (
                <p className="text-xs text-success">Fully reimbursed ✓</p>
              )}
            </div>
          )}

          {/* Link to parent (credits only) */}
          {isCredit && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                Reimburses
              </Label>
              {candidateParents.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">
                  No open group-pay expenses to link to. Mark the outgoing
                  expense as group pay first.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {/* None option */}
                  <button
                    onClick={() => setLinkedParentId(null)}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2 rounded-md border text-xs transition-colors text-left",
                      linkedParentId === null
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <X size={12} />
                      Not a reimbursement
                    </span>
                  </button>
                  {candidateParents.map((parent) => {
                    const expected = parent.expected_reimbursement ?? parent.amount
                    const remaining = expected - (parent.reimbursed_amount ?? 0)
                    return (
                      <button
                        key={parent.id}
                        onClick={() => setLinkedParentId(parent.id)}
                        className={cn(
                          "w-full flex items-center justify-between gap-3 px-3 py-2 rounded-md border text-xs transition-colors text-left",
                          linkedParentId === parent.id
                            ? "border-primary bg-primary/10 text-foreground"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        )}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Link2 size={12} className="shrink-0" />
                          <span className="min-w-0">
                            <span className="block truncate text-foreground">
                              {parent.merchant_name ?? parent.description ?? "Transaction"}
                            </span>
                            <span className="block text-[10px] text-muted-foreground">
                              {formatDate(parent.date)} · {formatCurrency(parent.amount)}
                            </span>
                          </span>
                        </span>
                        <span className="tabular-nums text-[10px] shrink-0 text-warning">
                          {formatCurrency(remaining)} owed
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          <Button
            onClick={handleSave}
            disabled={saving}
            className="w-full bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
