"use client"

import { useState } from "react"
import { CalendarClock, CircleCheck, IndianRupee, Package, Wallet } from "lucide-react"

import { balance, due, status, usePackages } from "@/components/common/services/package-data"
import { FormDropdown } from "@/components/common/shared/form-dropdown"
import { Badge } from "@/components/ui/badge"
import { todayInIndia } from "@/server/src/shared/customer-dates"
import { ReportEntry, ReportList, ReportToolbar, exportReportCsv, reportMoney, type ReportDateRange } from "./report-data-view"
import { ReportFeeChart } from "./report-fee-chart"
import { ReportSummaryCard } from "./report-summary-card"

const sorts = [
  { value: "sold", label: "Most sold" },
  { value: "collected", label: "Highest collected" },
  { value: "due", label: "Highest outstanding" },
  { value: "name", label: "Package name" },
]

const packageRow = (id: number, name: string) => ({
  id, name, sold: 0, active: 0, expiring: 0, collected: 0, due: 0, used: 0, reserved: 0, unused: 0, hasUnlimited: false,
})

export function ReportPackageTab({ dateRange }: { dateRange: ReportDateRange }) {
  const { data, isLoading, error, mutate } = usePackages()
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState("sold")
  const within = (date: string) => !dateRange || (date >= dateRange.start && date <= dateRange.end)
  const packages = new Map<number, ReturnType<typeof packageRow>>()
  for (const plan of data?.templates ?? []) {
    if (plan.id !== undefined) packages.set(plan.id, packageRow(plan.id, plan.name))
  }

  for (const sale of data?.sales ?? []) {
    const row = packages.get(sale.template_id) ?? packageRow(sale.template_id, sale.terms.name)
    for (const event of sale.events) {
      if (event.amount && (!dateRange || within(todayInIndia(new Date(event.happened))))) row.collected += event.amount
    }
    if (within(sale.purchased)) {
      row.sold++
      const state = status(sale)
      if (state === "Active" || state === "Expiring soon") row.active++
      if (state === "Expiring soon") row.expiring++
      if (!sale.cancelled) row.due += Math.max(0, due(sale))
      for (const item of sale.terms.items) {
        const visits = balance(sale, item)
        row.used += visits.used
        row.reserved += visits.reserved
        if (!sale.cancelled) {
          if (item.qty === null) row.hasUnlimited = true
          else row.unused += Math.max(0, visits.left)
        }
      }
    }
    packages.set(row.id, row)
  }

  const query = search.trim().toLowerCase()
  const rows = [...packages.values()]
    .filter((row) => (!dateRange || row.sold > 0 || row.collected !== 0) && row.name.toLowerCase().includes(query))
    .sort((a, b) => {
      if (sort === "collected") return b.collected - a.collected
      if (sort === "due") return b.due - a.due
      if (sort === "name") return a.name.localeCompare(b.name)
      return b.sold - a.sold
    })

  return (
    <section className="space-y-4" aria-label="Package report">
      <ReportToolbar search={search} onSearch={setSearch} placeholder="Search packages" exportDisabled={!rows.length || !!error}
        onExport={() => exportReportCsv("package-report", ["Package", "Sold", "Active", "Expiring soon", "Collected (INR)", "Outstanding (INR)", "Visits used", "Visits reserved", "Unused limited visits", "Includes unlimited visits"],
          rows.map((row) => [row.name, row.sold, row.active, row.expiring, row.collected, row.due, row.used, row.reserved, row.unused, row.hasUnlimited ? "Yes" : "No"]))}>
        <FormDropdown label="Sort by" value={sort} options={sorts} onChange={setSort} containerClassName="w-full min-w-0 sm:w-48" />
      </ReportToolbar>

      {!isLoading && !error && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
            <ReportSummaryCard label="Packages sold" value={String(rows.reduce((sum, row) => sum + row.sold, 0))} icon={<Package className="size-4" />} />
            <ReportSummaryCard label="Collected" value={reportMoney(rows.reduce((sum, row) => sum + row.collected, 0))} icon={<IndianRupee className="size-4" />} color="green" />
            <ReportSummaryCard label="Outstanding" value={reportMoney(rows.reduce((sum, row) => sum + row.due, 0))} icon={<Wallet className="size-4" />} color="amber" />
            <ReportSummaryCard label="Active" value={String(rows.reduce((sum, row) => sum + row.active, 0))} icon={<CircleCheck className="size-4" />} color="blue" />
            <ReportSummaryCard label="Expiring soon" value={String(rows.reduce((sum, row) => sum + row.expiring, 0))} icon={<CalendarClock className="size-4" />} color="amber" />
          </div>
          <p className="text-xs text-slate-600">Payments use collection dates. Status, balances and visits reflect the current state of purchases made during the selected period.</p>
          <ReportFeeChart title="Top packages by payments received" rows={rows.map((row) => ({ name: row.name, amount: row.collected }))} />
        </>
      )}

      <ReportList rows={rows} loading={isLoading} error={error} onRetry={() => void mutate()} empty="No packages match this report."
        renderRow={(row) => (
          <ReportEntry title={row.name} subtitle={`${row.active} active · ${row.expiring} expiring soon`}
            badge={<Badge variant="outline" className="border-purple-200 bg-purple-50 text-purple-700">{row.sold} sold</Badge>}
            facts={[
              { label: "Payments received", value: reportMoney(row.collected) },
              { label: "Outstanding", value: reportMoney(row.due) },
              { label: "Visits used", value: row.used },
              { label: "Visits reserved", value: row.reserved },
              { label: "Unused limited visits", value: row.unused },
              { label: "Unlimited visits", value: row.hasUnlimited ? "Included" : "—" },
            ]} />
        )} />
    </section>
  )
}
