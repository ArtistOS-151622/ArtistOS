"use client"

import { useEffect, useRef, useState, type FormEvent } from "react"
import { format } from "date-fns"
import { CreditCard } from "lucide-react"

import type { Inquiry } from "@/components/common/inquiries/inquiry-types"
import { DatePicker } from "@/components/common/shared/date-picker"
import { FloatingInput } from "@/components/common/shared/floating-input"
import { Badge } from "@/components/ui/badge"
import { getErrorMessage } from "@/lib/api"

export type EnrollmentValues = {
  enrollment_date: string
  total_fee: number
  paid_fee: number
}

export function CourseInquiryEnrollment({
  inquiry,
  disabled,
  onEnroll,
}: {
  inquiry: Inquiry
  disabled: boolean
  onEnroll: (values: EnrollmentValues) => Promise<void>
}) {
  const [date, setDate] = useState(() => format(new Date(), "yyyy-MM-dd"))
  const [error, setError] = useState("")
  const errorRef = useRef<HTMLParagraphElement>(null)
  const course = inquiry.course
  const unavailable = !course || !course.is_active

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: "nearest" })
  }, [error])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled || unavailable) return
    const fields = new FormData(event.currentTarget)
    if (!date) {
      setError("Choose an enrollment date.")
      return
    }

    setError("")
    try {
      await onEnroll({
        enrollment_date: date,
        total_fee: Number(fields.get("total_fee")),
        paid_fee: Number(fields.get("paid_fee")),
      })
    } catch (err) {
      setError(getErrorMessage(err, "Unable to enroll this student. Please try again."))
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs sm:p-4">
      <div className="space-y-1">
        <Badge variant="outline" className="border-purple-200 bg-purple-50 text-[#7c3aed]">Course Inquiry</Badge>
        <h3 className="break-words font-bold text-slate-900">{course?.name ?? inquiry.course_name}</h3>
      </div>
      <dl className="grid min-w-0 gap-3 text-sm sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-xs font-semibold text-slate-500">Student address</dt>
          <dd className="whitespace-pre-wrap break-words text-slate-800">{inquiry.customer?.address}</dd>
        </div>
        {inquiry.customer?.email && (
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-slate-500">Email</dt>
            <dd className="break-words text-slate-800">{inquiry.customer.email}</dd>
          </div>
        )}
      </dl>

      {inquiry.status === "new" && (
        unavailable ? (
          <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">This course is currently unavailable for enrollment.</p>
        ) : (
          <form id="confirm-course-enrollment" onSubmit={submit} className="space-y-4 border-t border-slate-100 pt-4">
            <DatePicker label="Enrollment Date" value={date} onChange={setDate} disabled={disabled} />
            <div className="grid gap-4 sm:grid-cols-2">
              <FloatingInput name="total_fee" label="Total fee" type="number" min={0} max={99999999.99} step="0.01" defaultValue={course.fee} icon={<CreditCard className="size-4" />} disabled={disabled} required />
              <FloatingInput name="paid_fee" label="Paid fee" type="number" min={0} max={99999999.99} step="0.01" defaultValue={0} icon={<CreditCard className="size-4" />} disabled={disabled} required />
            </div>
            {error && <p ref={errorRef} role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          </form>
        )
      )}
    </div>
  )
}
