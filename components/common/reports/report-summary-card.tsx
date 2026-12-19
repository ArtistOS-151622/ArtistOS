import type { ReactNode } from "react"
import { Card } from "@/components/ui/card"

const colors = {
  purple: "bg-violet-50 text-violet-600",
  green: "bg-emerald-50 text-emerald-700",
  red: "bg-rose-50 text-rose-600",
  blue: "bg-blue-50 text-blue-600",
  amber: "bg-amber-50 text-amber-700",
  indigo: "bg-indigo-50 text-indigo-600",
}

export function ReportSummaryCard({ label, value, subLabel, icon, color = "purple" }: {
  label: string
  value: string
  subLabel?: string
  icon: ReactNode
  color?: keyof typeof colors
}) {
  return (
    <Card className="@container relative min-w-0 gap-1 rounded-2xl border-white/80 bg-white p-3 shadow-sm sm:p-4">
      <p className="text-xs font-medium text-slate-600 @min-[12rem]:pr-10">{label}</p>
      <p className="text-base font-bold tracking-tight text-slate-900 tabular-nums [overflow-wrap:anywhere] @min-[12rem]:pr-10 @min-[14rem]:text-xl">{value}</p>
      {subLabel && <p className="text-xs text-slate-500">{subLabel}</p>}
      <span className={`absolute right-3 top-3 hidden size-9 place-items-center rounded-xl @min-[12rem]:grid ${colors[color]}`}>{icon}</span>
    </Card>
  )
}
