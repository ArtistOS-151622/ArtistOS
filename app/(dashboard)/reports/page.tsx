"use client"

import { useState } from "react"
import { endOfMonth, format, parseISO, startOfMonth, startOfYear, subMonths } from "date-fns"
import {
  BookOpen,
  GraduationCap,
  Package,
  Users,
  Flower2,
  CreditCard,
  CalendarDays,
  X,
} from "lucide-react"
import {
  PageHeader,
} from "@/components/common/dashboard/dashboard-header-context"
import { Button } from "@/components/ui/button"
import { AppModal } from "@/components/common/shared/app-modal"
import { DatePicker } from "@/components/common/shared/date-picker"
import { ReportCustomerTab } from "@/components/common/reports/report-customer-tab"
import { ReportCourseTab, ReportStudentTab } from "@/components/common/reports/report-academy-tab"
import { ReportPackageTab } from "@/components/common/reports/report-package-tab"
import { reportDate, type ReportDateRange } from "@/components/common/reports/report-data-view"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { todayInIndia } from "@/server/src/shared/customer-dates"
import { ReportServiceTab } from "@/components/common/reports/report-service-tab"
import { ReportPaymentTab } from "@/components/common/reports/report-payment-tab"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

const reportDay = (date: Date) => format(date, "yyyy-MM-dd")
const QUICK_RANGES = [
  { label: "This Month", getValue: (today: Date) => ({ start: reportDay(startOfMonth(today)), end: reportDay(endOfMonth(today)) }) },
  { label: "Last Month", getValue: (today: Date) => {
    const previous = subMonths(today, 1)
    return { start: reportDay(startOfMonth(previous)), end: reportDay(endOfMonth(previous)) }
  } },
  { label: "Last 3 Months", getValue: (today: Date) => ({ start: reportDay(subMonths(today, 3)), end: reportDay(today) }) },
  { label: "This Year", getValue: (today: Date) => ({ start: reportDay(startOfYear(today)), end: reportDay(today) }) },
]

const TABS = [
  { id: "customers", label: "Customers", icon: Users, Component: ReportCustomerTab },
  { id: "services", label: "Services", icon: Flower2, Component: ReportServiceTab },
  { id: "packages", label: "Packages", icon: Package, Component: ReportPackageTab },
  { id: "payments", label: "Payments", icon: CreditCard, Component: ReportPaymentTab },
  { id: "courses", label: "Courses", icon: BookOpen, Component: ReportCourseTab },
  { id: "students", label: "Students", icon: GraduationCap, Component: ReportStudentTab },
]

export default function ReportsPage() {
  const [dateRange, setDateRange] = useState<ReportDateRange>(null)
  const [activeQuickRange, setActiveQuickRange] = useState<string | null>(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [customStart, setCustomStart] = useState("")
  const [customEnd, setCustomEnd] = useState("")
  const periodLabel = activeQuickRange === "Custom dates" && dateRange
    ? `${reportDate(dateRange.start)} – ${reportDate(dateRange.end)}`
    : activeQuickRange ? `Period: ${activeQuickRange}` : "Date: All Time"

  function applyQuickRange(label: string | null, range: ReportDateRange) {
    setDateRange(range)
    setActiveQuickRange(label)
  }

  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        description="Track customers, services, packages, payments, courses and student enrollments."
      />

      <Tabs defaultValue="customers" className="w-full min-w-0 max-w-full gap-5 pb-12">
        {/* Navigation & Global Filters Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/60 p-1.5 sm:p-2 rounded-2xl border border-slate-200/80 shadow-xs w-full min-w-0">
          <TabsList className="grid w-full min-w-0 grid-cols-3 gap-1 rounded-xl border border-slate-200/60 bg-white p-1 shadow-xs group-data-horizontal/tabs:h-auto lg:w-auto lg:grid-cols-6">
            {TABS.map(({ id, label, icon: Icon }) => (
              <TabsTrigger key={id} value={id} className="min-w-0 flex-col gap-1 rounded-lg px-1.5 py-2 text-xs font-bold text-slate-600 data-active:bg-[#7c3aed] data-active:text-white sm:flex-row sm:px-3 sm:text-sm">
                <Icon className="size-3.5 shrink-0" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* Date Filter & Presets */}
          <div className="flex items-center gap-2 w-full lg:w-auto justify-between lg:justify-end min-w-0">
            {dateRange && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => applyQuickRange(null, null)}
                className="h-10 rounded-xl px-2.5 text-xs font-bold text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
              >
                <X className="size-3.5 mr-1" />
                Clear
              </Button>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex h-10 items-center justify-between sm:justify-start gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-bold text-slate-700 shadow-xs hover:bg-slate-50 transition flex-1 lg:flex-initial min-w-0">
                <div className="flex items-center gap-2 min-w-0 truncate">
                  <CalendarDays
                    className={cn(
                      "size-4 shrink-0",
                      activeQuickRange ? "text-[#7c3aed]" : "text-slate-400"
                    )}
                  />
                  <span className="truncate" title={periodLabel}>
                    {periodLabel}
                  </span>
                </div>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-2xl w-52 p-1.5">
                <DropdownMenuRadioGroup
                  value={activeQuickRange || "all"}
                  onValueChange={(val) => {
                    if (val === "all") {
                      applyQuickRange(null, null)
                    } else {
                      const r = QUICK_RANGES.find((x) => x.label === val)
                      if (r) {
                        applyQuickRange(r.label, r.getValue(parseISO(todayInIndia())))
                      }
                    }
                  }}
                >
                  <DropdownMenuRadioItem
                    value="all"
                    closeOnClick
                    className="rounded-xl cursor-pointer font-medium text-xs py-2"
                  >
                    All Time
                  </DropdownMenuRadioItem>
                  {QUICK_RANGES.map((r) => (
                    <DropdownMenuRadioItem
                      key={r.label}
                      value={r.label}
                      closeOnClick
                      className="rounded-xl cursor-pointer font-medium text-xs py-2"
                    >
                      {r.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                <DropdownMenuItem onClick={() => {
                  setCustomStart(dateRange?.start ?? "")
                  setCustomEnd(dateRange?.end ?? "")
                  setCustomOpen(true)
                }} className="rounded-xl text-xs font-medium">
                  Custom dates
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {TABS.map(({ id, Component }) => (
          <TabsContent key={id} value={id} className="min-w-0 max-w-full">
            <Component dateRange={dateRange} />
          </TabsContent>
        ))}
      </Tabs>
      <AppModal
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        title="Custom report dates"
        maxWidth="max-w-sm"
        footer={
          <Button disabled={!customStart || !customEnd || customStart > customEnd} onClick={() => {
            applyQuickRange("Custom dates", { start: customStart, end: customEnd })
            setCustomOpen(false)
          }}>
            Apply dates
          </Button>
        }
      >
        <div className="space-y-3">
          <DatePicker id="report-start-date" label="Start date" value={customStart} onChange={setCustomStart} showYearPicker />
          <DatePicker id="report-end-date" label="End date" value={customEnd} onChange={setCustomEnd} showYearPicker />
          {customStart && customEnd && customStart > customEnd && (
            <p role="alert" className="text-xs text-rose-700">End date must be on or after the start date.</p>
          )}
        </div>
      </AppModal>
    </>
  )
}
