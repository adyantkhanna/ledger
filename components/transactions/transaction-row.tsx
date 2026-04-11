"use client"

import { type Transaction } from "@/lib/supabase/types"
import { formatCurrency, formatRelativeDate } from "@/lib/format"
import { cn } from "@/lib/utils"
import { Link2, Users } from "lucide-react"

interface TransactionRowProps {
  transaction: Transaction & {
    category?: { name: string; icon: string; color: string } | null
    account?: { name: string; mask: string | null } | null
  }
  onClick?: () => void
  /**
   * Show the transaction date inline. Used on pages like Home where the
   * row is not already grouped under a date header. The Feed page groups
   * rows by date so it leaves this off.
   */
  showDate?: boolean
}

export function TransactionRow({ transaction: tx, onClick, showDate }: TransactionRowProps) {
  const isCredit = tx.amount < 0
  const isGroupPay = tx.is_group_pay
  const isLinkedReimbursement = Boolean(tx.linked_reimbursement_id)
  const pendingReimbursement =
    isGroupPay && (tx.reimbursed_amount ?? 0) < (tx.expected_reimbursement ?? tx.amount)

  const netAmount = isGroupPay
    ? tx.amount - (tx.reimbursed_amount ?? 0)
    : tx.amount

  return (
    <button
      onClick={onClick}
      className="w-full flex items-center gap-3 px-4 py-3 hover:bg-accent/40 transition-colors text-left group"
    >
      {/* Category icon */}
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-sm"
        style={{
          backgroundColor: tx.category?.color
            ? `${tx.category.color}22`
            : "#8b5cf622",
        }}
      >
        {tx.category?.icon ?? "💰"}
      </div>

      {/* Merchant + category */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-sm text-foreground truncate">
            {tx.merchant_name ?? tx.description ?? "Unknown"}
          </span>
          {isGroupPay && (
            <Users
              size={11}
              className={cn(
                "shrink-0",
                pendingReimbursement ? "text-warning" : "text-muted-foreground"
              )}
            />
          )}
          {isLinkedReimbursement && (
            <Link2 size={11} className="shrink-0 text-muted-foreground" />
          )}
          {tx.pending && (
            <span className="text-[10px] text-muted-foreground border border-border rounded px-1">
              pending
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <span
            className="text-[10px] truncate"
            style={{ color: tx.category?.color ?? "#6b6b6b" }}
          >
            {tx.category?.name ?? "Uncategorized"}
          </span>
          {tx.account?.mask && (
            <span className="text-[10px] text-muted-foreground">
              ···{tx.account.mask}
            </span>
          )}
          {showDate && (
            <span className="text-[10px] text-muted-foreground tabular-nums">
              {formatRelativeDate(tx.date)}
            </span>
          )}
        </div>
      </div>

      {/* Amount */}
      <div className="text-right shrink-0">
        <div
          className={cn(
            "text-sm font-medium tabular-nums",
            isCredit ? "text-success" : "text-foreground"
          )}
        >
          {isCredit ? "+" : ""}
          {formatCurrency(Math.abs(isGroupPay ? netAmount : tx.amount))}
        </div>
        {isGroupPay && tx.expected_reimbursement && (
          <div className="text-[10px] text-muted-foreground tabular-nums">
            of {formatCurrency(tx.amount)}
          </div>
        )}
      </div>
    </button>
  )
}
