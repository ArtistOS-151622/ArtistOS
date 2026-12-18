"use client"

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { reportMoney } from "./report-data-view"

const chartConfig = { amount: { label: "Collected", color: "#7c3aed" } } satisfies ChartConfig

export function ReportFeeChart({ title, rows }: { title: string; rows: { name: string; amount: number }[] }) {
  const ranked = rows.filter((row) => row.amount > 0).sort((a, b) => b.amount - a.amount).slice(0, 5)
  if (!ranked.length) return null

  return (
    <Card className="min-w-0 rounded-2xl border-slate-200/80 bg-white shadow-xs">
      <CardHeader><CardTitle className="text-sm font-bold text-slate-900">{title}</CardTitle></CardHeader>
      <CardContent>
        <ChartContainer config={chartConfig} className="h-52 w-full">
          <BarChart accessibilityLayer data={ranked} margin={{ top: 8, right: 5, bottom: 4, left: 6 }}>
            <CartesianGrid vertical={false} />
            <XAxis dataKey="name" axisLine={false} tickLine={false} minTickGap={12}
              tickFormatter={(name: string) => name.length > 12 ? name.slice(0, 11) + "…" : name} />
            <YAxis axisLine={false} tickLine={false} width={57} tickFormatter={(value: number) =>
              new Intl.NumberFormat("en-IN", { notation: "compact", style: "currency", currency: "INR" }).format(value)} />
            <ChartTooltip content={<ChartTooltipContent formatter={(value) => reportMoney(Number(value))} />} />
            <Bar dataKey="amount" fill="var(--color-amount)" radius={[5, 5, 0, 0]} maxBarSize={46} />
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
