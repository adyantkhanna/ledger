"use client"

import { useState } from "react"
import { type Transaction, type Category } from "@/lib/supabase/types"
import { formatCurrency, formatDate } from "@/lib/format"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { createClient } from "@/lib/supabase/client"
import { useQueryClient } from "@tanstack/react-query"
import { cn } from "@/lib/utils"

interface TransactionSheetProps {
  transaction: (Transaction & {
    category?: { name: string; icon: string; color: string } | null
    account?: { name: string; mask: string | null } | null
  }) | null
  categories: Category[]
  open: boolean
  onClose: () => void
}

export function TransactionSheet({ transaction: tx, categories, open, onClose }: TransactionSheetProps) {
  const queryClient = useQueryClient()
  const [saving, setSaving] = useState(false)
  const [categoryId, setCategoryId] = useState(tx?.category_id ?? null)
  const [notes, setNotes] = useState(tx?.notes ?? "")
  const [isGroupPay, setIsGroupPay] = useState(tx?.is_group_pay ?? false)
  const [expectedReimbursement, setExpectedReimbursement] = useState(
    tx?.expected_reimbursement?.toString() ?? ""
  )

  if (!tx) return null

  const isCredit = tx.amount < 0

  async function handleSave() {
    if (!tx) return
    setSaving(true)
    const supabase = createClient()

    const updates: Partial<Transaction> = {
      category_id: categoryId,
      notes: notes || null,
      is_group_pay: isGroupPay,
      expected_reimbursement: isGroupPay && expectedReimbursement
        ? parseFloat(expectedReimbursement)
        : null,
    }

    await supabase.from("transactions").update(updates).eq("id", tx.id)

    // Save merchant → category rule
    if (categoryId && tx.merchant_name) {
      await supabase.from("merchant_category_rules").upsert({
        user_id: tx.user_id,
        merchant_name: tx.merchant_name,
        category_id: categoryId,
      }, { onConflict: "user_id,merchant_name" })
    }

    queryClient.invalidateQueries({ queryKey: ["transactions"] })
    queryClient.invalidateQueries({ queryKey: ["summary"] })
    setSaving(false)
    onClose()
  }

  return (
    <Sheet open={open} onOpenChange={onClose}>
      <SheetContent
        side="bottom"
        className="bg-card border-t border-border rounded-t-xl max-h-[85vh] overflow-y-auto"
      >
        <SheetHeader className="pb-4 border-b border-border">
          <SheetTitle className="text-left">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-base font-medium text-foreground">
                  {tx.merchant_name ?? tx.description ?? "Transaction"}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {formatDate(tx.date)}
                  {tx.account && ` · ···${tx.account.mask}`}
                </p>
              </div>
              <span
                className={cn(
                  "text-lg font-semibold tabular-nums",
                  isCredit ? "text-success" : "text-foreground"
                )}
              >
                {isCredit ? "+" : "−"}
                {formatCurrency(Math.abs(tx.amount))}
              </span>
            </div>
          </SheetTitle>
        </SheetHeader>

        <div className="space-y-5 pt-5 pb-6">
          {/* Category */}
          <div className="space-y-2">
            <Label className="text-xs text-muted-foreground uppercase tracking-wider">
              Category
            </Label>
            <div className="grid grid-cols-3 gap-1.5">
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

          {/* Group pay */}
          {!isCredit && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-xs text-muted-foreground uppercase tracking-wider">
                  Group pay
                </Label>
                <button
                  onClick={() => setIsGroupPay(!isGroupPay)}
                  className={cn(
                    "relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors",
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
                  <p className="text-xs text-muted-foreground">
                    Already received: {formatCurrency(tx.reimbursed_amount ?? 0)}
                  </p>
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
