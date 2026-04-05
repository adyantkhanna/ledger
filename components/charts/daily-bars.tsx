"use client"

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts"
import { formatCurrency } from "@/lib/format"

interface DailyBarsProps {
  data: { day: number; amount: number }[]
}

export function DailyBars({ data }: DailyBarsProps) {
  return (
    <div className="h-36">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barSize={6}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" vertical={false} />
          <XAxis
            dataKey="day"
            tick={{ fill: "#6b6b6b", fontSize: 10, fontFamily: "inherit" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => (v % 7 === 0 ? String(v) : "")}
          />
          <YAxis hide />
          <Tooltip
            contentStyle={{
              backgroundColor: "#111",
              border: "1px solid #1f1f1f",
              borderRadius: "6px",
              fontFamily: "inherit",
              fontSize: "12px",
            }}
            formatter={(value) => [formatCurrency(Number(value ?? 0)), "Spent"]}
            labelFormatter={(l) => `Day ${l}`}
            labelStyle={{ color: "#6b6b6b" }}
            itemStyle={{ color: "#f0f0f0" }}
          />
          <Bar dataKey="amount" fill="#8b5cf6" opacity={0.75} radius={[2, 2, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
