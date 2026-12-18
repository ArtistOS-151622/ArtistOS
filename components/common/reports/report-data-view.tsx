"use client"

import { useState, type ReactNode } from "react"
import { Download, FileText, Search } from "lucide-react"

import { SkeletonCard } from "@/components/common/shared/skeleton-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"

export type ReportDateRange = { start: string; end: string } | null

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 })
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })
export const reportMoney = (amount: number) => currency.format(amount)
export const reportDate = (value?: string | null) => value ? dateFormat.format(new Date(value)) : "—"

export function exportReportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const cell = (value: string | number) => {
    if (typeof value === "number") return String(Math.round(value * 100) / 100)
    const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value
    return `"${safe.replaceAll('"', '""')}"`
  }
  const csv = [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n")
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }))
  const link = document.createElement("a")
  link.href = url
  link.download = `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function ReportToolbar({
  search, onSearch, placeholder, children, onExport, exportDisabled,
}: {
  search: string
  onSearch: (value: string) => void
  placeholder: string
  children?: ReactNode
  onExport: () => void
  exportDisabled: boolean
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs">
      <div className="relative min-w-0 flex-[1_1_13rem]">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <Input type="search" aria-label={placeholder} placeholder={placeholder} value={search}
          onChange={(event) => onSearch(event.target.value)}
          className="h-10 rounded-xl border-slate-200 pl-10" />
      </div>
      {children}
      <Button type="button" variant="outline" onClick={onExport} disabled={exportDisabled} className="h-10 rounded-xl">
        <Download className="size-4" /> Export CSV
      </Button>
    </div>
  )
}

export function ReportEntry({ title, subtitle, badge, facts }: {
  title: string
  subtitle?: string
  badge?: ReactNode
  facts: { label: string; value: string | number }[]
}) {
  return (
    <Card className="h-full min-w-0 rounded-2xl border-slate-200/80 bg-white py-4 shadow-xs">
      <CardContent className="space-y-3 px-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-sm font-bold text-slate-900">{title}</h3>
            {subtitle && <p className="mt-1 break-words text-xs text-slate-600">{subtitle}</p>}
          </div>
          {badge}
        </div>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-slate-100 pt-3 sm:grid-cols-3">
          {facts.map(({ label, value }) => (
            <div className="min-w-0" key={label}>
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="break-words text-sm font-semibold text-slate-800">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  )
}

export function ReportList<T extends { id: number }>({ rows, renderRow, loading, error, onRetry, empty }: {
  rows: T[]
  renderRow: (row: T) => ReactNode
  loading: boolean
  error: unknown
  onRetry: () => void
  empty: string
}) {
  const [limit, setLimit] = useState(24)
  if (loading) return <div className="grid gap-3 md:grid-cols-2"><SkeletonCard /><SkeletonCard /></div>
  if (error || rows.length === 0) {
    return (
      <Card className="rounded-2xl border-dashed border-slate-200 bg-white shadow-xs">
        <CardContent className="flex flex-col items-center gap-3 py-5 text-center">
          <FileText className="size-5 text-violet-600" />
          {error ? (
            <>
              <p role="alert" className="text-sm text-slate-700">Unable to load this report.</p>
              <Button size="sm" variant="outline" onClick={onRetry}>Try again</Button>
            </>
          ) : <p className="text-sm text-slate-600">{empty}</p>}
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
        {rows.slice(0, limit).map((row) => <li key={row.id} className="min-w-0">{renderRow(row)}</li>)}
      </ul>
      {rows.length > limit && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => setLimit((value) => value + 24)}>Show more</Button>
        </div>
      )}
    </div>
  )
}
