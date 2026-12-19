import { Card, CardContent } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { BookOpen, CreditCard, MoreVertical, Users } from "lucide-react"
import { courseEndDate } from "./course-dates"
import type { Course } from "./course-types"
import { Progress } from "@/components/ui/progress"
import { TabsList, TabsTrigger } from "@/components/ui/tabs"

export const rupees = (amount: number) => "₹" + amount.toLocaleString("en-IN", { maximumFractionDigits: 2 })
export const academyDate = (date: string) => new Date(date).toLocaleDateString("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata",
})

export function courseDateRange(course: Course) {
  const end = courseEndDate(course)
  return course.start_date && [
    academyDate(course.start_date),
    end && end !== course.start_date && academyDate(end),
  ].filter(Boolean).join(" – ")
}

export function AcademyTabs({ detail = false }: { detail?: boolean }) {
  return (
    <TabsList className="grid w-full grid-cols-3 rounded-2xl border border-slate-100 bg-white p-1 shadow-sm group-data-horizontal/tabs:h-12">
      {[
        { value: "courses", label: detail ? "Overview" : "Courses", Icon: BookOpen },
        { value: "students", label: "Students", Icon: Users },
        { value: "payments", label: "Payments", Icon: CreditCard },
      ].map(({ value, label, Icon }) => (
        <TabsTrigger key={value} value={value} className="min-w-0 rounded-xl px-1 text-xs font-semibold text-slate-600 data-active:bg-violet-600 data-active:text-white sm:px-4 sm:text-sm">
          <Icon className="hidden min-[390px]:block" />{label}
        </TabsTrigger>
      ))}
    </TabsList>
  )
}

export function AcademyCard({ header, menu, label, children }: {
  header: React.ReactNode
  menu: React.ReactNode
  label: string
  children: React.ReactNode
}) {
  return (
    <Card className="@container min-w-0 gap-0 rounded-2xl border-slate-100 bg-white py-0 shadow-md shadow-purple-950/5">
      <CardContent className="flex min-w-0 flex-col gap-3 p-3.5">
        <div className="flex items-center gap-2.5 border-b border-slate-200 pb-3">
          {header}
          <DropdownMenu>
            <DropdownMenuTrigger aria-label={label} className="inline-flex size-7 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 sm:size-8">
              <MoreVertical className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">{menu}</DropdownMenuContent>
          </DropdownMenu>
        </div>
        {children}
      </CardContent>
    </Card>
  )
}

export function CourseCapacity({ count, limit, detail = false }: {
  count: number
  limit: number | null
  detail?: boolean
}) {
  const percent = limit ? Math.min(100, Math.round((count / limit) * 100)) : null
  return (
    <div className={detail ? "space-y-2" : "space-y-1"}>
      <div className="flex items-center justify-between text-xs font-medium text-slate-600">
        <span>{detail ? "Batch capacity" : "Students"}</span>
        <span>
          {count} / {limit ?? <><span aria-hidden="true" className="text-sm leading-none text-violet-700">∞</span><span className="sr-only">unlimited</span></>} seats
          {detail && limit && (count >= limit ? " · Full" : ` (${percent}%)`)}
        </span>
      </div>
      <Progress
        value={percent}
        aria-label={limit ? "Seats filled" : "Unlimited seats"}
        className={limit ? undefined : "[&_[data-slot=progress-indicator]]:w-full [&_[data-slot=progress-indicator]]:bg-[repeating-linear-gradient(115deg,#a78bfa_0_6px,#ddd6fe_6px_10px)]"}
      />
    </div>
  )
}

export function FeeSummary({ total, paid, pending, course = false }: {
  total: number
  paid: number
  pending: number
  course?: boolean
}) {
  return (
    <dl className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs tabular-nums">
      {[
        [course ? "Course fee" : "Total fee", rupees(total), "text-slate-900"],
        [course ? "Collected" : "Paid", rupees(paid), "text-emerald-700"],
        ["Pending", rupees(pending), pending ? "text-amber-700" : "text-slate-600"],
      ].map(([label, value, color]) => (
        <div key={label} className="min-w-0">
          <dt className="text-slate-500">{label}</dt>
          <dd className={`mt-0.5 font-bold [overflow-wrap:anywhere] sm:text-sm ${color}`}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function AcademyFormActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-white px-5 py-3 sm:-bottom-6 sm:-mx-6 sm:-mb-6 sm:px-6 [&_button]:h-10">
      {children}
    </div>
  )
}
