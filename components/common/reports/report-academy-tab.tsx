"use client"

import { useState } from "react"
import useSWR from "swr"
import { BookOpen, CreditCard, IndianRupee, Users, Wallet } from "lucide-react"

import type { Course, CourseStudent } from "@/components/common/courses/course-types"
import { FormDropdown } from "@/components/common/shared/form-dropdown"
import { Badge } from "@/components/ui/badge"
import { ReportEntry, ReportList, ReportToolbar, exportReportCsv, reportDate, reportMoney, type ReportDateRange } from "./report-data-view"
import { ReportFeeChart } from "./report-fee-chart"
import { ReportSummaryCard } from "./report-summary-card"

type ReportCourse = Pick<Course, "id" | "name" | "start_date" | "is_active" | "max_students" | "fee">
type ReportStudent = Pick<CourseStudent, "id" | "course_id" | "name" | "phone" | "email" | "enrollment_date" |
  "status" | "payment_status" | "total_fee" | "paid_fee" | "pending_fee" | "certificate_issued">
type AcademyResponse = { courses: ReportCourse[]; students: ReportStudent[] }

const courseStatuses = [
  { value: "all", label: "All courses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
]
const studentStatuses = [
  { value: "all", label: "All statuses" },
  { value: "enrolled", label: "Enrolled" },
  { value: "ongoing", label: "Ongoing" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
]
const paymentStatuses = [
  { value: "all", label: "All payments" },
  { value: "full_paid", label: "Paid in full" },
  { value: "partial", label: "Partially paid" },
  { value: "unpaid", label: "Unpaid" },
]
const courseSorts = [
  { value: "name", label: "Course name" },
  { value: "enrollments", label: "Most enrollments" },
  { value: "collected", label: "Highest collected" },
  { value: "due", label: "Highest balance due" },
]
const studentSorts = [
  { value: "recent", label: "Latest enrollment" },
  { value: "name", label: "Student name" },
  { value: "due", label: "Highest balance due" },
]
const selectionClass = "min-w-0 flex-[1_1_calc(50%-0.4rem)] sm:flex-[0_1_11rem]"
const statusLabel = (status: string, options: { value: string; label: string }[]) =>
  options.find((option) => option.value === status)?.label ?? status

function useAcademyReport(dateRange: ReportDateRange) {
  const params = dateRange ? "?" + new URLSearchParams({ start_date: dateRange.start, end_date: dateRange.end }) : ""
  return useSWR<AcademyResponse>("/api/reports/academy" + params)
}

export function ReportCourseTab({ dateRange }: { dateRange: ReportDateRange }) {
  const { data, isLoading, error, mutate } = useAcademyReport(dateRange)
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState("all")
  const [sort, setSort] = useState("name")

  const counts = new Map<number, { enrolled: number; cancelled: number; collected: number; due: number }>()
  for (const student of data?.students ?? []) {
    const count = counts.get(student.course_id) ?? { enrolled: 0, cancelled: 0, collected: 0, due: 0 }
    count.collected += student.paid_fee
    if (student.status === "cancelled") {
      count.cancelled++
    } else {
      count.enrolled++
      count.due += student.pending_fee
    }
    counts.set(student.course_id, count)
  }
  const query = search.trim().toLowerCase()
  const rows = (data?.courses ?? [])
    .filter((course) => (!dateRange || counts.has(course.id)) && course.name.toLowerCase().includes(query)
      && (status === "all" || course.is_active === (status === "active")))
    .map((course) => ({ ...course, ...(counts.get(course.id) ?? { enrolled: 0, cancelled: 0, collected: 0, due: 0 }) }))
    .sort((a, b) => {
      if (sort === "enrollments") return b.enrolled - a.enrolled
      if (sort === "collected") return b.collected - a.collected
      if (sort === "due") return b.due - a.due
      return a.name.localeCompare(b.name)
    })

  return (
    <section className="space-y-4" aria-label="Course report">
      <ReportToolbar search={search} onSearch={setSearch} placeholder="Search courses" exportDisabled={!rows.length || !!error}
        onExport={() => exportReportCsv("course-report", ["Course", "Status", "Start date", "Course fee (INR)", "Seat limit", "Enrollments", "Cancelled", "Collected (INR)", "Balance due (INR)"],
          rows.map((row) => [row.name, row.is_active ? "Active" : "Inactive", row.start_date ?? "", row.fee,
            row.max_students ?? "Unlimited", row.enrolled, row.cancelled, row.collected, row.due]))}>
        <FormDropdown label="Course status" value={status} options={courseStatuses} onChange={setStatus} containerClassName={selectionClass} />
        <FormDropdown label="Sort by" value={sort} options={courseSorts} onChange={setSort} containerClassName={selectionClass} />
      </ReportToolbar>

      {!isLoading && !error && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <ReportSummaryCard label="Courses" value={String(rows.length)} icon={<BookOpen className="size-4" />} />
            <ReportSummaryCard label="Enrollments" value={String(rows.reduce((sum, row) => sum + row.enrolled, 0))} icon={<Users className="size-4" />} color="blue" />
            <ReportSummaryCard label="Fees collected" value={reportMoney(rows.reduce((sum, row) => sum + row.collected, 0))} icon={<IndianRupee className="size-4" />} color="green" />
            <ReportSummaryCard label="Balance due" value={reportMoney(rows.reduce((sum, row) => sum + row.due, 0))} icon={<Wallet className="size-4" />} color="amber" />
          </div>
          <p className="text-xs text-slate-600">Dates filter enrollments. Fee totals are current balances for those enrollments. Cancelled enrollments are excluded from balances due.</p>
          <ReportFeeChart title="Top courses by fees collected" rows={rows.map((row) => ({ name: row.name, amount: row.collected }))} />
        </>
      )}

      <ReportList rows={rows} loading={isLoading} error={error} onRetry={() => void mutate()} empty="No courses match this report."
        renderRow={(row) => (
          <ReportEntry title={row.name} subtitle={row.start_date ? "Starts " + reportDate(row.start_date) : undefined}
            badge={<Badge variant="outline" className={row.is_active ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "bg-slate-50 text-slate-600"}>{row.is_active ? "Active" : "Inactive"}</Badge>}
            facts={[
              { label: "Course fee", value: reportMoney(row.fee) },
              { label: "Seat limit", value: row.max_students ?? "Unlimited" },
              { label: "Enrollments", value: row.enrolled },
              { label: "Cancelled", value: row.cancelled },
              { label: "Collected", value: reportMoney(row.collected) },
              { label: "Balance due", value: reportMoney(row.due) },
            ]} />
        )} />
    </section>
  )
}

export function ReportStudentTab({ dateRange }: { dateRange: ReportDateRange }) {
  const { data, isLoading, error, mutate } = useAcademyReport(dateRange)
  const [search, setSearch] = useState("")
  const [courseId, setCourseId] = useState("all")
  const [status, setStatus] = useState("all")
  const [payment, setPayment] = useState("all")
  const [sort, setSort] = useState("recent")
  const courses = new Map((data?.courses ?? []).map((course) => [course.id, course.name]))
  const query = search.trim().toLowerCase()

  const rows = (data?.students ?? [])
    .map((student) => ({
      ...student,
      course: courses.get(student.course_id) ?? "Course unavailable",
      due: student.status === "cancelled" ? 0 : student.pending_fee,
    }))
    .filter((student) =>
      (courseId === "all" || String(student.course_id) === courseId)
      && (status === "all" || student.status === status)
      && (payment === "all" || student.payment_status === payment)
      && [student.name, student.phone, student.email, student.course].some((value) => value?.toLowerCase().includes(query)))
    .sort((a, b) => {
      if (sort === "name") return a.name.localeCompare(b.name)
      if (sort === "due") return b.due - a.due
      return b.enrollment_date.localeCompare(a.enrollment_date) || b.id - a.id
    })

  return (
    <section className="space-y-4" aria-label="Student report">
      <ReportToolbar search={search} onSearch={setSearch} placeholder="Search students" exportDisabled={!rows.length || !!error}
        onExport={() => exportReportCsv("student-report", ["Student", "Phone", "Email", "Course", "Enrollment date", "Enrollment status", "Payment status", "Total fee (INR)", "Paid (INR)", "Balance due (INR)", "Certificate issued"],
          rows.map((row) => [row.name, row.phone, row.email ?? "", row.course, row.enrollment_date, statusLabel(row.status, studentStatuses),
            statusLabel(row.payment_status, paymentStatuses), row.total_fee, row.paid_fee, row.due, row.certificate_issued ? "Yes" : "No"]))}>
        <FormDropdown label="Course" value={courseId} onChange={setCourseId} containerClassName={selectionClass}
          options={[{ value: "all", label: "All courses" }, ...[...courses].map(([id, name]) => ({ value: String(id), label: name }))]} />
        <FormDropdown label="Enrollment status" value={status} options={studentStatuses} onChange={setStatus} containerClassName={selectionClass} />
        <FormDropdown label="Payment status" value={payment} options={paymentStatuses} onChange={setPayment} containerClassName={selectionClass} />
        <FormDropdown label="Sort by" value={sort} options={studentSorts} onChange={setSort} containerClassName={selectionClass} />
      </ReportToolbar>

      {!isLoading && !error && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <ReportSummaryCard label="Enrollments" value={String(rows.length)} icon={<Users className="size-4" />} />
            <ReportSummaryCard label="Paid in full" value={String(rows.filter((row) => row.payment_status === "full_paid").length)} icon={<CreditCard className="size-4" />} color="blue" />
            <ReportSummaryCard label="Fees collected" value={reportMoney(rows.reduce((sum, row) => sum + row.paid_fee, 0))} icon={<IndianRupee className="size-4" />} color="green" />
            <ReportSummaryCard label="Balance due" value={reportMoney(rows.reduce((sum, row) => sum + row.due, 0))} icon={<Wallet className="size-4" />} color="amber" />
          </div>
          <p className="text-xs text-slate-600">Dates filter enrollments. Cancelled enrollments are excluded from the balance due total.</p>
        </>
      )}

      <ReportList rows={rows} loading={isLoading} error={error} onRetry={() => void mutate()} empty="No students match this report."
        renderRow={(row) => (
          <ReportEntry title={row.name} subtitle={[row.course, row.phone].filter(Boolean).join(" · ")}
            badge={<Badge variant="outline" className={row.status === "cancelled" ? "border-rose-200 bg-rose-50 text-rose-700" : "border-purple-200 bg-purple-50 text-purple-700"}>{statusLabel(row.status, studentStatuses)}</Badge>}
            facts={[
              { label: "Enrolled", value: reportDate(row.enrollment_date) },
              { label: "Payment", value: statusLabel(row.payment_status, paymentStatuses) },
              { label: "Certificate", value: row.certificate_issued ? "Issued" : "Pending" },
              { label: "Total fee", value: reportMoney(row.total_fee) },
              { label: "Paid", value: reportMoney(row.paid_fee) },
              { label: "Balance due", value: reportMoney(row.due) },
            ]} />
        )} />
    </section>
  )
}
