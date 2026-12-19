"use client"

import { useEffect, useState } from "react"
import { ChevronDown, CreditCard, Download, MessageCircle } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { api } from "@/lib/api"
import { studentPhoneNumber, type CourseStudent } from "./course-types"
import { academyDate, rupees } from "./academy-ui"

export type PaymentActions = {
  receiptDownloading: boolean
  onAddPayment: (student: CourseStudent) => void
  onDownloadReceipt: (student: CourseStudent) => void
}

export function FeeAction({ student, onAddPayment, onDownloadReceipt, receiptDownloading }: PaymentActions & { student: CourseStudent }) {
  const paid = student.payment_status === "full_paid"
  if (!student.total_fee) return <Badge className="self-center justify-self-end bg-slate-100 text-slate-600">No fee</Badge>
  return (
    <Button
      className="h-10 rounded-xl px-2 text-xs"
      disabled={paid ? receiptDownloading : !student.pending_fee}
      onClick={() => paid ? onDownloadReceipt(student) : onAddPayment(student)}
    >
      {paid ? <><Download /> Receipt</> : <><CreditCard /> Add payment</>}
    </Button>
  )
}

type Entry = { at: string; amount: number }

function PaymentHistory({ student }: { student: CourseStudent }) {
  const [entries, setEntries] = useState<Entry[]>()
  const [error, setError] = useState(false)
  useEffect(() => {
    let active = true
    api.get<{ student: { payment_history?: Entry[] } }>(`/api/courses/students/${student.id}`)
      .then(({ data }) => {
        if (active) setEntries(data.student.payment_history ?? [])
      })
      .catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [student.id])

  if (error) return <p>Could not load payment history.</p>
  if (!entries) return <p>Loading payment history…</p>
  const opening = Math.round((student.paid_fee - entries.reduce((n, entry) => n + entry.amount, 0)) * 100) / 100
  return (
    <div className="space-y-2 text-xs text-slate-600">
      <h4 className="font-semibold text-slate-900">Payment history</h4>
      {opening > 0 && <p className="flex justify-between">Earlier payments <strong>{rupees(opening)}</strong></p>}
      {!entries.length && !opening && <p>No payments recorded.</p>}
      {entries.map((entry, index) => (
        <p className="flex justify-between" key={index}>
          {academyDate(entry.at)} · {entry.amount < 0 ? "Adjustment" : "Payment"}
          <strong>{rupees(entry.amount)}</strong>
        </p>
      ))}
    </div>
  )
}

function PaymentRow({ student, ...actions }: PaymentActions & { student: CourseStudent }) {
  const [expanded, setExpanded] = useState(false)
  const paid = student.payment_status === "full_paid"
  const partial = student.payment_status === "partial"
  const message = `Hi ${student.name}, your remaining fee for ${student.course?.name ?? "your course"} is ${rupees(student.pending_fee)}. Please let us know if you have any questions.`
  const amounts = [
    ["Total fee", rupees(student.total_fee), "text-slate-900"],
    ["Paid", rupees(student.paid_fee), "text-emerald-700"],
    ["Pending", rupees(student.pending_fee), student.pending_fee ? "text-amber-700" : "text-slate-500"],
  ]

  return (
    <tbody className="border-t border-slate-100 first-of-type:border-0 @max-[52rem]:block">
      <tr className="@max-[52rem]:grid @max-[52rem]:grid-cols-3 @max-[52rem]:gap-y-3 @max-[52rem]:p-3">
        <td className="col-span-3 min-w-0 @min-[52rem]:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900 [overflow-wrap:anywhere]">{student.name}</span>
            {!!student.total_fee && (
              <Badge className={paid ? "bg-emerald-50 text-emerald-700" : partial ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"}>
                {paid ? "Fully paid" : partial ? "Partial" : "Unpaid"}
              </Badge>
            )}
            {student.status === "cancelled" && <Badge variant="secondary">Cancelled</Badge>}
          </div>
          <p className="mt-1 text-xs text-slate-500 [overflow-wrap:anywhere]">{student.course?.name} · {student.phone}</p>
        </td>
        {amounts.map(([label, value, color]) => (
          <td key={label} className={`min-w-0 bg-slate-50 px-2 py-2 text-xs font-semibold tabular-nums [overflow-wrap:anywhere] @min-[52rem]:bg-transparent @min-[52rem]:text-right @min-[52rem]:text-sm ${color}`}>
            <span className="mb-1 block font-normal text-slate-500 @min-[52rem]:hidden">{label}</span>
            {value}
          </td>
        ))}
        <td className="col-span-3 @min-[52rem]:px-4">
          <div className="flex items-center justify-end gap-2 @max-[52rem]:[&>*]:flex-1">
            {student.pending_fee > 0 && student.status !== "cancelled" && (
              <Button
                variant="outline"
                className="h-10 rounded-xl border-emerald-200 px-2 text-xs text-emerald-700 hover:bg-emerald-50"
                nativeButton={false}
                render={<a target="_blank" rel="noopener noreferrer" href={`https://wa.me/${studentPhoneNumber(student.phone).slice(1)}?text=${encodeURIComponent(message)}`} />}
              >
                <MessageCircle /> Remind
              </Button>
            )}
            <FeeAction student={student} {...actions} />
          </div>
        </td>
        <td className="col-span-3 text-center @min-[52rem]:pr-3">
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            aria-label={`Payment history for ${student.name}`}
            onClick={() => setExpanded(!expanded)}
            className="gap-1 text-xs text-violet-700 hover:bg-violet-50"
          >
            <span><span className="@min-[52rem]:hidden">Payment </span>History</span>
            <ChevronDown className={expanded ? "rotate-180" : ""} />
          </Button>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-violet-50/50 @max-[52rem]:block">
          <td colSpan={6} className="p-4 @max-[52rem]:block">
            <PaymentHistory key={student.paid_fee} student={student} />
          </td>
        </tr>
      )}
    </tbody>
  )
}

export function AcademyPayments({ students, ...actions }: PaymentActions & { students: CourseStudent[] }) {
  if (!students.length) return <Card className="p-8 text-center text-sm text-slate-500">No matching student payments.</Card>
  return (
    <Card className="@container gap-0 overflow-hidden rounded-2xl border-slate-100 bg-white py-0">
      <table aria-label="Student payments" className="w-full table-fixed text-left text-sm @max-[52rem]:block">
        <thead className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500 @max-[52rem]:hidden">
          <tr>
            <th scope="col" className="p-4">Student / Course</th>
            {["Total fee", "Paid", "Pending"].map((label) => (
              <th key={label} scope="col" className="w-[12%] px-2 text-right">{label}</th>
            ))}
            <th scope="col" className="w-64 px-4 text-right">Actions</th>
            <th scope="col" className="w-28 pr-3 text-center">History</th>
          </tr>
        </thead>
        {students.map((student) => <PaymentRow key={student.id} student={student} {...actions} />)}
      </table>
    </Card>
  )
}
