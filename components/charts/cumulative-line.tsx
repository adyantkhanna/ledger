"use client"

import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts"
import { formatCurrency } from "@/lib/format"

interface CumulativeLineProps {
  // Array of {day: number, actual: number, pace: number}
  data: { day: number; actual: number; pace: number }[]
  budget?: number
}

export function CumulativeLine({ data, budget }: CumulativeLineProps) {
  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" vertical={false} />
          <XAxis
            dataKey="day"
            tick={{ fill: "#6b6b6b", fontSize: 10, fontFamily: "inherit" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => (v % 5 === 0 ? String(v) : "")}
          />
          <YAxis
            tick={{ fill: "#6b6b6b", fontSize: 10, fontFamily: "inherit" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
            width={40}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#111",
              border: "1px solid #1f1f1f",
              borderRadius: "6px",
              fontFamily: "inherit",
              fontSize: "12px",
            }}
            formatter={(value, name) => [
              formatCurrency(Number(value ?? 0)),
              name === "actual" ? "Actual" : "Budget pace",
            ]}
            itemStyle={{ color: "#f0f0f0" }}
            labelFormatter={(label) => `Day ${label}`}
            labelStyle={{ color: "#6b6b6b" }}
          />
          {/* Budget line */}
          {budget && (
            <ReferenceLine
              y={budget}
              stroke="#ef4444"
              strokeDasharray="4 4"
              strokeWidth={1}
              label={{ value: "Budget", fill: "#ef4444", fontSize: 10, position: "right" }}
            />
          )}
          {/* Pace line (dashed) */}
          <Area
            type="monotone"
            dataKey="pace"
            stroke="#6b6b6b"
            strokeDasharray="3 3"
            strokeWidth={1}
            fill="none"
            dot={false}
          />
          {/* Actual spend */}
          <Area
            type="monotone"
            dataKey="actual"
            stroke="#8b5cf6"
            strokeWidth={2}
            fill="url(#actualGrad)"
            dot={false}
            activeDot={{ r: 3, fill: "#8b5cf6", strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
