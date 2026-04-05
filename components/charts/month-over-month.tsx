"use client"

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { formatCurrency } from "@/lib/format"

interface MonthOverMonthProps {
  data: { label: string; amount: number }[]
}

export function MonthOverMonth({ data }: MonthOverMonthProps) {
  return (
    <div className="h-36">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "#6b6b6b", fontSize: 10, fontFamily: "inherit" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "#6b6b6b", fontSize: 10, fontFamily: "inherit" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
            width={36}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#111",
              border: "1px solid #1f1f1f",
              borderRadius: "6px",
              fontFamily: "inherit",
              fontSize: "12px",
            }}
            formatter={(value) => [formatCurrency(Number(value ?? 0)), "Spent"]}
            labelStyle={{ color: "#6b6b6b" }}
            itemStyle={{ color: "#f0f0f0" }}
          />
          <Bar dataKey="amount" radius={[3, 3, 0, 0]}>
            {data.map((_, i) => (
              <rect
                key={i}
                fill={i === data.length - 1 ? "#8b5cf6" : "#2a2a2a"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
