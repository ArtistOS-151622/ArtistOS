"use client"

import { useState } from "react"
import { Edit3, Eye, EyeOff, GraduationCap, MessageCircle, PhoneCall, Trash2 } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Progress } from "@/components/ui/progress"
import { studentPhoneNumber, type CourseStudent } from "./course-types"
import { academyDate, FeeSummary, AcademyCard } from "./academy-ui"
import { FeeAction, type PaymentActions } from "./academy-payments"

export function StudentCard({ student, onEdit, onDelete, ...actions }: PaymentActions & {
  student: CourseStudent
  onEdit: (student: CourseStudent) => void
  onDelete: (student: CourseStudent) => void
}) {
  const [details, setDetails] = useState(false)
  const phone = studentPhoneNumber(student.phone)
  const initials = student.name.trim().split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()
  const percent = student.total_fee ? Math.min(100, Math.round(student.paid_fee / student.total_fee * 100)) : 100
  return (
    <AcademyCard
      label="Student actions"
      header={
        <>
          <Avatar size="lg" className="rounded-xl">
            <AvatarFallback className="rounded-xl bg-violet-50 font-semibold text-violet-700">{initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h3 className="break-words font-semibold text-slate-900">{student.name}</h3>
            <p className="mt-0.5 text-xs text-slate-500 [overflow-wrap:anywhere]">{phone}</p>
          </div>
          <Badge className="bg-violet-50 text-violet-700 capitalize">{student.status}</Badge>
        </>
      }
      menu={
        <>
          <DropdownMenuItem onClick={() => onEdit(student)}><Edit3 /> Edit student</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => onDelete(student)}><Trash2 /> Delete record</DropdownMenuItem>
        </>
      }
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-sm font-medium text-violet-700 [overflow-wrap:anywhere]">
            <GraduationCap className="size-4 shrink-0" />{student.course?.name}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Enrolled {academyDate(student.enrollment_date)}</p>
        </div>
        <Button variant="outline" size="icon" nativeButton={false} render={<a href={`tel:${phone}`} aria-label="Call student" />}><PhoneCall /></Button>
        <Button variant="outline" size="icon" className="text-emerald-600" nativeButton={false} render={<a href={`https://wa.me/${phone.slice(1)}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp student" />}><MessageCircle /></Button>
      </div>
      <div className="space-y-1">
        <p className="flex justify-between text-xs font-medium text-slate-600">Fee progress <span>{percent}%</span></p>
        <Progress value={percent} aria-label="Fees paid" />
      </div>
      <FeeSummary total={student.total_fee} paid={student.paid_fee} pending={student.pending_fee} />
      {details && (
        <div className="space-y-1 text-xs text-slate-600 [overflow-wrap:anywhere]">
          <p>{student.address}</p>
          <p>{student.email}</p>
          <p>{student.notes}</p>
          <p>Certificate {student.certificate_issued ? "issued" : "not issued"}</p>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2 @min-[21rem]:[&_button]:text-sm">
        <Button variant="outline" className="h-10 rounded-xl border-violet-200 px-1 text-xs text-violet-700 hover:bg-violet-50 hover:text-violet-800" aria-expanded={details} onClick={() => setDetails(!details)}>
          {details ? <EyeOff /> : <Eye />}
          {details ? "Hide details" : "View details"}
        </Button>
        <FeeAction student={student} {...actions} />
      </div>
    </AcademyCard>
  )
}
