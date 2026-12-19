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
  Info,
  X,
} from "lucide-react"
import { HeaderPortal, PageHeader } from "@/components/common/dashboard/dashboard-header-context"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { Button } from "@/components/ui/button"
import { AppModal } from "@/components/common/shared/app-modal"
import { DatePicker } from "@/components/common/shared/date-picker"
import { ReportCustomerTab } from "@/components/common/reports/report-customer-tab"
import { ReportCourseTab, ReportStudentTab } from "@/components/common/reports/report-academy-tab"
import { ReportPackageTab } from "@/components/common/reports/report-package-tab"
import { ReportMobileActions, reportDate, type ReportDateRange } from "@/components/common/reports/report-data-view"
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
import { useIsMobile } from "@/lib/hooks/use-is-mobile"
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
  { id: "customers", info: "Filtered by booking date. Cancelled bookings count toward payments received but have no bill or balance due.", label: "Customers", icon: Users, Component: ReportCustomerTab },
  { id: "services", info: "Service usage and revenue use booking dates. Cancelled bookings are excluded.", label: "Services", icon: Flower2, Component: ReportServiceTab },
  { id: "packages", info: "Payments use collection dates. Status, balances and visits reflect the current state of purchases made during the selected period.", label: "Packages", icon: Package, Component: ReportPackageTab },
  { id: "payments", info: "Collections use payment dates. Pending balances use booking dates.", label: "Payments", icon: CreditCard, Component: ReportPaymentTab },
  { id: "courses", info: "Dates filter enrollments. Fee totals are current balances for those enrollments. Cancelled enrollments are excluded from balances due.", label: "Courses", icon: BookOpen, Component: ReportCourseTab },
  { id: "students", info: "Dates filter enrollments. Cancelled enrollments are excluded from the balance due total.", label: "Students", icon: GraduationCap, Component: ReportStudentTab },
]

function ReportInfo({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        aria-label="How this report is calculated"
        delay={150}
        closeOnClick={false}
        onClick={() => setOpen(!open)}
        onBlur={() => setOpen(false)}
        className="grid h-11 w-9 shrink-0 place-items-center rounded-xl md:w-11 md:rounded-2xl border border-slate-100 bg-white text-violet-600 shadow-sm hover:bg-violet-50"
      >
        <Info className="size-4.5" />
      </TooltipTrigger>
      <TooltipContent side="bottom" className="max-w-[min(18rem,85vw)] rounded-xl p-3 leading-relaxed">
        {text}
      </TooltipContent>
    </Tooltip>
  )
}

export default function ReportsPage() {
  const isMobile = useIsMobile()
  const [tab, setTab] = useState("customers")
  const [dateRange, setDateRange] = useState<ReportDateRange>(null)
  const [activeQuickRange, setActiveQuickRange] = useState<string | null>(null)
  const [customOpen, setCustomOpen] = useState(false)
  const [customStart, setCustomStart] = useState("")
  const [customEnd, setCustomEnd] = useState("")
  const periodLabel = activeQuickRange === "Custom dates" && dateRange
    ? `${reportDate(dateRange.start)} – ${reportDate(dateRange.end)}`
    : activeQuickRange ?? "All time"

  function applyQuickRange(label: string | null, range: ReportDateRange) {
    setDateRange(range)
    setActiveQuickRange(label)
  }

  const actions = (
    <div className="flex shrink-0 items-center gap-1 md:max-w-sm md:gap-2">
      <ReportInfo text={TABS.find((item) => item.id === tab)!.info} />
      {!isMobile && dateRange && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => applyQuickRange(null, null)}
          aria-label="Clear date filter"
          className="size-10 shrink-0 rounded-xl bg-white text-slate-500 hover:text-rose-600"
        >
          <X className="size-4" />
        </Button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Report period, ${periodLabel}`}
          className="inline-flex h-11 w-9 min-w-0 items-center justify-center gap-2 rounded-xl border border-slate-100 bg-white md:w-auto md:rounded-2xl md:px-3 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 sm:text-sm"
        >
          <CalendarDays className={cn("size-4 shrink-0", dateRange ? "text-violet-600" : "text-slate-400")} />
          <span className="hidden truncate md:block">{periodLabel}</span>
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
            {isMobile && activeQuickRange === "Custom dates" ? periodLabel : "Custom dates"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        description="Track customers, services, packages, payments, courses and student enrollments."
      />

      <HeaderPortal actions={isMobile ? null : actions} />
      <ReportMobileActions.Provider value={isMobile ? actions : null}>
        <Tabs value={tab} onValueChange={setTab} className="w-full min-w-0 gap-3.5 pb-8">
          <TabsList className="grid w-full grid-cols-3 gap-1 rounded-2xl border border-white/80 bg-white/90 p-1 shadow-sm group-data-horizontal/tabs:h-auto md:grid-cols-6">
            {TABS.map(({ id, label, icon: Icon }) => (
              <TabsTrigger
                key={id}
                value={id}
                className="h-10 min-w-0 rounded-xl px-1 text-xs font-semibold text-slate-600 data-active:bg-violet-600 data-active:text-white xl:text-sm"
              >
                <Icon className="hidden size-4 min-[420px]:block md:hidden xl:block" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>

          {TABS.map(({ id, Component }) => (
            <TabsContent key={id} value={id} className="min-w-0 max-w-full">
              <Component dateRange={dateRange} />
            </TabsContent>
          ))}
        </Tabs>
      </ReportMobileActions.Provider>
      <AppModal
        open={customOpen}
        onClose={() => setCustomOpen(false)}
        title="Custom report dates"
        maxWidth="max-w-sm"
        footer={
          <Button className="h-11 w-full rounded-xl" disabled={!customStart || !customEnd || customStart > customEnd} onClick={() => {
            applyQuickRange("Custom dates", { start: customStart, end: customEnd })
            setCustomOpen(false)
          }}>
            Apply dates
          </Button>
        }
      >
        <div className="space-y-3">
          <DatePicker id="report-start-date" label="Start date" value={customStart} onChange={(value) => { setCustomStart(value); if (customEnd < value) setCustomEnd("") }} showYearPicker />
          <DatePicker id="report-end-date" label="End date" value={customEnd} onChange={setCustomEnd} minDate={customStart} />
          {customStart && customEnd && customStart > customEnd && (
            <p role="alert" className="text-xs text-rose-700">End date must be on or after the start date.</p>
          )}
        </div>
      </AppModal>
    </>
  )
}
