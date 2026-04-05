"use client"

import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts"
import { formatCurrency } from "@/lib/format"

interface SpendingDonutProps {
  data: { name: string; value: number; color: string; icon: string }[]
  total: number
}

export function SpendingDonut({ data, total }: SpendingDonutProps) {
  if (data.length === 0) {
    return (
      <div className="h-48 flex items-center justify-center text-muted-foreground text-sm">
        No data
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={60}
              outerRadius={80}
              paddingAngle={2}
              dataKey="value"
              strokeWidth={0}
            >
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.color} opacity={0.85} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: "#111",
                border: "1px solid #1f1f1f",
                borderRadius: "6px",
                fontFamily: "inherit",
                fontSize: "12px",
              }}
              formatter={(value) => [formatCurrency(Number(value ?? 0)), String(value ?? "")]}
              itemStyle={{ color: "#f0f0f0" }}
              labelStyle={{ color: "#6b6b6b" }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      {/* Legend */}
      <div className="space-y-1.5">
        {data.slice(0, 8).map((item) => (
          <div key={item.name} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-xs text-muted-foreground">
                {item.icon} {item.name}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground tabular-nums">
                {total > 0 ? Math.round((item.value / total) * 100) : 0}%
              </span>
              <span className="text-xs text-foreground tabular-nums">
                {formatCurrency(item.value)}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
