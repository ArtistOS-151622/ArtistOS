"use client"

import { useEffect, useState } from "react"
import {
  CreditCard,
  Download,
  Edit3,
  Flower2,
  GraduationCap,
  ImageIcon,
  Plus,
  Trash2,
  Users,
  X,
} from "lucide-react"

import type { Course, CourseStudent } from "@/components/common/courses/course-types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { AppModal } from "@/components/common/shared/app-modal"
import { api } from "@/lib/api"

type CourseDetailDrawerProps = {
  course: Course | null
  students: CourseStudent[]
  open: boolean
  onClose: () => void
  onAddStudent: (course: Course) => void
  onEditStudent: (student: CourseStudent) => void
  onAddPayment: (student: CourseStudent) => void
  onDeleteStudent: (student: CourseStudent) => void
  receiptDownloading: boolean
  onDownloadReceipt: (student: CourseStudent) => void
}

export function CourseDetailDrawer({
  course,
  students,
  open,
  onClose,
  onAddStudent,
  onEditStudent,
  onAddPayment,
  onDeleteStudent,
  receiptDownloading,
  onDownloadReceipt,
}: CourseDetailDrawerProps) {
  const [courseImages, setCourseImages] = useState<any[]>([])
  const [loadingImages, setLoadingImages] = useState(false)
  const [zoomImage, setZoomImage] = useState<{ url: string; name: string } | null>(null)

  useEffect(() => {
    let isMounted = true
    if (!course?.id || !open) {
      setCourseImages([])
      setLoadingImages(false)
      return
    }

    async function loadImages() {
      try {
        setLoadingImages(true)
        const { data } = await api.get(`/api/courses/${course!.id}/portfolio`)
        if (isMounted) {
          setCourseImages(data.data?.files || [])
        }
      } catch (err) {
        console.error("Failed to load course images:", err)
      } finally {
        if (isMounted) {
          setLoadingImages(false)
        }
      }
    }

    loadImages()
    return () => {
      isMounted = false
    }
  }, [course?.id, open])

  if (!course || !open) return null

  const courseStudents = students.filter((s) => s.course_id === course.id)
  const totalCollected = courseStudents.reduce((sum, s) => sum + (Number(s.paid_fee) || 0), 0)
  const totalExpected = courseStudents.reduce((sum, s) => sum + (Number(s.total_fee) || 0), 0)
  const totalDue = Math.max(0, totalExpected - totalCollected)

  const maxSeats = course.max_students || null
  const seatsFilled = courseStudents.filter((student) => student.status !== "cancelled").length
  const isFull = maxSeats !== null && seatsFilled >= maxSeats
  const seatPercent = maxSeats ? Math.min(100, Math.round((seatsFilled / maxSeats) * 100)) : null

  return (
    <AppModal
      open={open}
      onClose={onClose}
      title={course.name}
      description={`${course.duration} ${course.batch_timing ? `• ${course.batch_timing}` : ""}`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Course Info Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3 text-center">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">Course Fee</span>
            <span className="text-base font-extrabold text-slate-900">₹{course.fee.toLocaleString("en-IN")}</span>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3 text-center">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">Fees Collected</span>
            <span className="text-base font-extrabold text-emerald-700">₹{totalCollected.toLocaleString("en-IN")}</span>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3 text-center col-span-2 sm:col-span-1">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">Pending Due</span>
            <span className="text-base font-extrabold text-amber-700">₹{totalDue.toLocaleString("en-IN")}</span>
          </div>
        </div>

        {/* Seat Capacity Progress */}
        {maxSeats && (
          <div className="space-y-1.5 rounded-2xl border border-slate-100 bg-slate-50/50 p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                <Users className="size-3.5 text-purple-600" />
                Batch Capacity
              </span>
              <span className={isFull ? "font-bold text-rose-600" : "font-bold text-slate-800"}>
                {isFull ? "Batch Full" : `${seatsFilled} / ${maxSeats} Seats Filled (${seatPercent}%)`}
              </span>
            </div>
            <Progress value={seatPercent || 0} className="h-2 bg-slate-200" />
          </div>
        )}

        {/* Syllabus / Description */}
        {course.description && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Course Syllabus & Details</h4>
            <p className="text-xs text-slate-600 bg-slate-50/60 p-3.5 rounded-2xl border border-slate-100 leading-relaxed whitespace-pre-wrap">
              {course.description}
            </p>
          </div>
        )}

        {/* Services Taught */}
        {course.services && course.services.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Flower2 className="size-3.5 text-purple-600" /> Services Taught in this Course
            </h4>
            <div className="flex flex-wrap gap-2">
              {course.services.map((s) => (
                <span
                  key={s.id}
                  className="rounded-xl bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-800 border border-purple-200/60"
                >
                  {s.service_name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Course Photos */}
        {(loadingImages || courseImages.length > 0) && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                <ImageIcon className="size-3.5 text-purple-600" /> Course Photos
                {!loadingImages && <span className="text-slate-400">({courseImages.length})</span>}
              </h4>
              {loadingImages && (
                <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-purple-500 animate-ping" />
                  Loading photos…
                </span>
              )}
            </div>

            {loadingImages ? (
              <div className="grid grid-cols-3 gap-2.5">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-24 rounded-xl border border-slate-200/80 bg-slate-100/90 animate-pulse flex flex-col items-center justify-center gap-1 p-2"
                  >
                    <div className="size-7 rounded-lg bg-slate-200/80" />
                    <div className="h-2.5 w-14 rounded bg-slate-200/80" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                {courseImages.map((img) => (
                  <div
                    key={img.id}
                    onClick={() =>
                      setZoomImage({
                        url: img.public_url,
                        name: img.original_name || "Course Photo",
                      })
                    }
                    className="group relative h-24 rounded-xl overflow-hidden border border-slate-200/80 bg-slate-100 cursor-pointer shadow-2xs hover:shadow-md transition"
                  >
                    <img
                      src={img.public_url}
                      alt={img.original_name || "Course Photo"}
                      className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                      <span className="opacity-0 group-hover:opacity-100 text-white text-[10px] font-medium bg-black/60 px-2 py-0.5 rounded-full transition-opacity">
                        View
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Enrolled Students Section */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <GraduationCap className="size-4 shrink-0 text-[#7c3aed]" />
              Enrolled Students ({courseStudents.length})
            </h4>
            <Button
              size="sm"
              onClick={() => onAddStudent(course)}
              disabled={isFull}
              className="text-xs font-semibold rounded-xl bg-[#7c3aed] hover:bg-[#6d28d9] text-white shadow-sm h-8"
            >
              <Plus className="size-3.5 mr-1" /> Enroll Student
            </Button>
          </div>

          {courseStudents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
              No students are enrolled in this course yet.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {courseStudents.map((st) => (
                <li
                  key={st.id}
                  className="flex min-w-0 flex-col gap-3 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-sm transition hover:border-purple-200 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="min-w-0 text-sm font-bold text-slate-900 [overflow-wrap:anywhere]">{st.name}</span>
                      {st.pending_fee > 0 ? (
                        <Badge className="bg-amber-100 text-amber-800">
                          ₹{st.pending_fee.toLocaleString("en-IN")} due
                        </Badge>
                      ) : (
                        <Badge className="bg-emerald-100 text-emerald-700">{st.total_fee > 0 ? "Paid" : "No fee"}</Badge>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-slate-600">
                      <span>{st.phone}</span>
                      <span>Paid: ₹{st.paid_fee.toLocaleString("en-IN")} / ₹{st.total_fee.toLocaleString("en-IN")}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 sm:shrink-0 sm:justify-end sm:border-0 sm:pt-0">
                    {st.pending_fee > 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onAddPayment(st)}
                        className="h-10 rounded-xl border-amber-200 text-xs text-amber-800 hover:bg-amber-50 sm:h-8"
                      >
                        <CreditCard className="size-3.5" /> Pay
                      </Button>
                    )}
                    {st.payment_status === "full_paid" && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => onDownloadReceipt(st)}
                        disabled={receiptDownloading}
                        className="h-10 rounded-xl bg-emerald-50 text-xs text-emerald-700 hover:bg-emerald-100 sm:h-8"
                        aria-label={`Download receipt for ${st.name}`}
                      >
                        <Download className="size-4" /> Receipt
                      </Button>
                    )}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => onEditStudent(st)}
                      className="size-10 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-800 sm:size-8"
                      aria-label={`Edit ${st.name}`}
                      title="Edit student"
                    >
                      <Edit3 className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => onDeleteStudent(st)}
                      className="size-10 rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-700 sm:size-8"
                      aria-label={`Delete ${st.name}`}
                      title="Delete student"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Lightbox Zoom Modal */}
      {zoomImage && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
          onClick={() => setZoomImage(null)}
        >
          <div
            className="relative max-w-2xl max-h-[85vh] bg-black rounded-2xl overflow-hidden shadow-2xl flex flex-col items-center border border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setZoomImage(null)}
              className="absolute top-3 right-3 size-8 rounded-full bg-black/70 hover:bg-white hover:text-black text-white flex items-center justify-center transition-colors z-20"
            >
              <X className="size-4" />
            </button>
            <img
              src={zoomImage.url}
              alt={zoomImage.name}
              className="max-h-[75vh] w-auto object-contain rounded-t-2xl"
            />
            <div className="p-3 text-center text-xs text-white/90 w-full bg-slate-900 truncate">
              {zoomImage.name}
            </div>
          </div>
        </div>
      )}
    </AppModal>
  )
}
