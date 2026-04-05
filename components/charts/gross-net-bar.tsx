"use client"

import { formatCurrency } from "@/lib/format"
import { cn } from "@/lib/utils"

interface GrossNetBarProps {
  gross: number
  net: number
  reimbursed: number
}

export function GrossNetBar({ gross, net, reimbursed }: GrossNetBarProps) {
  if (gross === 0) {
    return (
      <div className="text-sm text-muted-foreground text-center py-4">No spending data</div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Gross bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Gross spending</span>
          <span className="tabular-nums text-foreground">{formatCurrency(gross)}</span>
        </div>
        <div className="h-2 bg-muted rounded-full overflow-hidden relative">
          <div className="h-full bg-primary/50 rounded-full" style={{ width: "100%" }} />
          {reimbursed > 0 && (
            <div
              className="absolute inset-y-0 left-0 bg-success/60 rounded-full"
              style={{ width: `${(reimbursed / gross) * 100}%` }}
              title={`Reimbursed: ${formatCurrency(reimbursed)}`}
            />
          )}
        </div>
      </div>

      {/* Net bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">Net cost (after reimbursements)</span>
          <span className="tabular-nums text-foreground">{formatCurrency(net)}</span>
        </div>
        <div className="h-2 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary rounded-full"
            style={{ width: `${(net / gross) * 100}%` }}
          />
        </div>
      </div>

      {/* Summary row */}
      {reimbursed > 0 && (
        <div className="flex items-center gap-3 pt-1">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-success/60" />
            <span className="text-xs text-muted-foreground">
              Reimbursed: {formatCurrency(reimbursed)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-xs text-muted-foreground">
              Net: {formatCurrency(net)}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
