"use client"

import { CardServiceList } from "@/components/common/shared/card-service-list"
import { courseDateRange, CourseCapacity, FeeSummary, AcademyCard } from "./academy-ui"
import {
  Clock,
  Copy,
  Edit3,
  CalendarDays,
  GraduationCap,
  Trash2,
  Users,
} from "lucide-react"
import { toast } from "sonner"

import type { Course } from "@/components/common/courses/course-types"
import { useGuardContext } from "@/components/common/subscription/subscription-guard-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"

type CourseCardProps = {
  course: Course
  onViewDetails: (course: Course, tab: "courses" | "students") => void
  onDuplicate: (course: Course) => void
  onEdit: (course: Course) => void
  onDelete: (course: Course) => void
  onAddStudent: (course: Course) => void
}

export function CourseCard({
  course,
  onViewDetails,
  onDuplicate,
  onEdit,
  onDelete,
  onAddStudent,
}: CourseCardProps) {
  const { isReadOnly } = useGuardContext()
  const studentsCount = course.students_count || 0
  const maxSeats = course.max_students || null
  const isFull = maxSeats ? studentsCount >= maxSeats : false

  async function copyInquiryLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/inquiry/course/${course.inquiry_form_code}`)
      toast.success("Course inquiry link copied")
    } catch {
      toast.error("Unable to copy the course inquiry link.")
    }
  }

  return (
    <AcademyCard
      label="Course actions"
      header={
        <>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-600">
            <GraduationCap className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="break-words font-semibold text-slate-900">
              <button type="button" className="text-left hover:text-violet-700" onClick={() => onViewDetails(course, "courses")}>
                {course.name}
              </button>
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="size-3.5 shrink-0" />{course.duration}
            </p>
          </div>
          <Badge className={!course.is_active ? "bg-slate-100 text-slate-600" : isFull ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}>
            {!course.is_active ? "Inactive" : isFull ? "Full" : "Active"}
          </Badge>
        </>
      }
      menu={
        <>
          {!isFull && course.is_active && course.inquiry_form_code && (
            <DropdownMenuItem onClick={() => void copyInquiryLink()} disabled={isReadOnly} className="cursor-pointer">
              <Copy className="size-4 mr-2 text-purple-600" /> Copy Inquiry Link
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => onViewDetails(course, "courses")} className="cursor-pointer">
            <Users className="size-4 mr-2 text-purple-600" /> Course details
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onAddStudent(course)} disabled={isFull || !course.is_active} className="cursor-pointer">
            <GraduationCap className="size-4 mr-2 text-emerald-600" /> Enroll Student
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onEdit(course)} className="cursor-pointer">
            <Edit3 className="size-4 mr-2 text-blue-600" /> Edit Course
          </DropdownMenuItem>
          <DropdownMenuItem disabled={isReadOnly} onClick={() => onDuplicate(course)}>
            <Copy /> Duplicate course
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => onDelete(course)} className="text-rose-600 focus:text-rose-600 cursor-pointer">
            <Trash2 className="size-4 mr-2" /> Delete Course
          </DropdownMenuItem>
        </>
      }
    >
      {(course.start_date || course.batch_timing) && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-600">
          {course.start_date && (
            <span className="flex items-center gap-1.5">
              <CalendarDays className="size-3.5 shrink-0 text-violet-500" />
              {courseDateRange(course)}
            </span>
          )}
          {course.batch_timing && (
            <span className="flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
              <Clock className="size-3.5 shrink-0 text-violet-500" />
              {course.batch_timing}
            </span>
          )}
        </div>
      )}
      <CardServiceList className="mt-1.5 px-2.5 pt-3 pb-1.5" services={(course.services ?? []).map((s) => ({ id: s.id, name: s.service_name }))} />
      <CourseCapacity count={studentsCount} limit={maxSeats} />
      <FeeSummary course total={course.fee} paid={course.total_collected ?? 0} pending={course.total_pending ?? 0} />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-10 rounded-xl border-violet-200 text-violet-700" onClick={() => onViewDetails(course, "students")}>
          <Users /> Students
        </Button>
        <Button className="h-10 rounded-xl" disabled={isFull || !course.is_active} onClick={() => onAddStudent(course)}>
          <GraduationCap /> Enroll
        </Button>
      </div>
    </AcademyCard>
  )
}
