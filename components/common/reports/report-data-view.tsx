"use client"

import { createContext, useContext, useState, type ReactNode } from "react"
import { Download, FileText, Search, SlidersHorizontal } from "lucide-react"

import { SkeletonCard } from "@/components/common/shared/skeleton-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel,
  DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"

export type ReportDateRange = { start: string; end: string } | null

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2 })
export const reportAxisMoney = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 }).format
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })
export const reportMoney = (amount: number) => currency.format(amount)
export const reportDate = (value?: string | null) => value ? dateFormat.format(new Date(value)) : "—"

export function exportReportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const cell = (value: string | number = "") => {
    if (typeof value === "number") return String(Math.round(value * 100) / 100)
    const safe = /^\s*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value ?? ""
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

type ReportFilter = {
  label: string
  value: string
  options: { label: string; value: string }[]
  onChange: (value: string) => void
}

export const ReportMobileActions = createContext<ReactNode>(null)

export function ReportToolbar({
  search, onSearch, placeholder, filters, onExport, exportDisabled, children,
}: {
  search: string
  onSearch: (value: string) => void
  placeholder: string
  children?: ReactNode
  filters: ReportFilter[]
  onExport: () => void
  exportDisabled: boolean
}) {
  const mobileActions = useContext(ReportMobileActions)
  const applied = filters.filter((filter) => filter.value !== filter.options[0]?.value)
  return (
    <div className="flex min-w-0 items-center gap-1 md:gap-2">
      <div className="relative min-w-0 flex-1 max-sm:focus-within:[&>svg]:hidden">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 md:left-3 size-4 -translate-y-1/2 text-slate-400" />
        <Input type="search" aria-label={placeholder} placeholder={placeholder} value={search}
          onChange={(event) => onSearch(event.target.value)}
          className="h-11 w-full rounded-xl border-slate-100 bg-white pl-8 text-sm shadow-sm max-sm:focus:pl-2 md:pl-10" />
      </div>
      {children}
      {mobileActions}
      {!!filters.length && (
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Sort and filter, ${applied.length} applied`}
            className={`flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border max-md:w-9 md:px-3 text-sm font-medium shadow-sm ${applied.length ? "border-violet-300 bg-violet-50 text-violet-700" : "border-slate-100 bg-white text-slate-700"}`}
          >
            <SlidersHorizontal className="size-4 text-violet-600" />
            <span className="hidden max-w-48 truncate md:inline">
              {filters.length === 1 ? filters[0].options.find((item) => item.value === filters[0].value)?.label : "Sort & filter"}
            </span>
            {applied.length > 0 && <span className="hidden text-xs font-semibold md:inline">{applied.length}</span>}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60 rounded-2xl p-1.5">
            {filters.map(({ label, value, options, onChange }, index) => (
              <DropdownMenuGroup key={label}>
                {index > 0 && <DropdownMenuSeparator />}
                <DropdownMenuLabel>{label}</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
                  {options.map((item) => (
                    <DropdownMenuRadioItem key={item.value} value={item.value} closeOnClick className="min-h-9 rounded-xl">
                      <span className="break-words">{item.label}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuGroup>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <Button aria-label="Export CSV" title="Export CSV" onClick={onExport} disabled={exportDisabled} className="h-11 rounded-xl max-md:w-9 max-md:px-0 md:px-4">
        <Download /><span className="hidden md:inline">Export CSV</span>
      </Button>
    </div>
  )
}

export function ReportError({ retry }: { retry: () => void }) {
  return (
    <Card className="flex-row flex-wrap items-center justify-center gap-3 p-5 text-sm">
      <p role="alert">Unable to load this report.</p>
      <Button variant="outline" onClick={retry}>Try again</Button>
    </Card>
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
  if (error) return <ReportError retry={onRetry} />
  if (rows.length === 0) {
    return (
      <Card className="rounded-2xl border-dashed border-slate-200 bg-white shadow-xs">
        <CardContent className="flex flex-col items-center gap-3 py-5 text-center">
          <FileText className="size-5 text-violet-600" />
          <p className="text-sm text-slate-600">{empty}</p>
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
