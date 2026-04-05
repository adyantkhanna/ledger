"use client"

import { formatCurrency } from "@/lib/format"
import { cn } from "@/lib/utils"

interface CalendarHeatmapProps {
  year: number
  month: number
  dailyData: Record<string, number>
}

const DAYS_OF_WEEK = ["S", "M", "T", "W", "T", "F", "S"]

function getIntensity(amount: number, max: number): number {
  if (!amount || !max) return 0
  return Math.min(amount / max, 1)
}

export function CalendarHeatmap({ year, month, dailyData }: CalendarHeatmapProps) {
  const daysInMonth = new Date(year, month, 0).getDate()
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay()
  const max = Math.max(...Object.values(dailyData), 1)

  const cells: (number | null)[] = [
    ...Array(firstDayOfWeek).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  // Pad to full weeks
  while (cells.length % 7 !== 0) cells.push(null)

  return (
    <div className="space-y-1.5">
      {/* Day headers */}
      <div className="grid grid-cols-7 gap-1">
        {DAYS_OF_WEEK.map((d, i) => (
          <div key={i} className="text-center text-[10px] text-muted-foreground py-0.5">
            {d}
          </div>
        ))}
      </div>
      {/* Weeks */}
      <div className="grid grid-cols-7 gap-1">
        {cells.map((day, i) => {
          if (!day) {
            return <div key={i} className="aspect-square rounded-sm" />
          }
          const amount = dailyData[String(day)] ?? 0
          const intensity = getIntensity(amount, max)
          const today = new Date()
          const isToday =
            today.getFullYear() === year &&
            today.getMonth() + 1 === month &&
            today.getDate() === day

          return (
            <div
              key={i}
              title={`Day ${day}: ${formatCurrency(amount)}`}
              className={cn(
                "aspect-square rounded-sm transition-opacity",
                isToday && "ring-1 ring-primary"
              )}
              style={{
                backgroundColor:
                  amount > 0
                    ? `rgba(139, 92, 246, ${0.15 + intensity * 0.75})`
                    : "#1a1a1a",
              }}
            />
          )
        })}
      </div>
      {/* Legend */}
      <div className="flex items-center gap-1.5 justify-end pt-1">
        <span className="text-[10px] text-muted-foreground">Less</span>
        {[0.15, 0.35, 0.55, 0.75, 0.95].map((op) => (
          <div
            key={op}
            className="w-3 h-3 rounded-sm"
            style={{ backgroundColor: `rgba(139, 92, 246, ${op})` }}
          />
        ))}
        <span className="text-[10px] text-muted-foreground">More</span>
      </div>
    </div>
  )
}
