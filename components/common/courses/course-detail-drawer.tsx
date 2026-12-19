"use client"

import { useEffect, useState } from "react"
import { Flower2, ImageIcon, Plus, Search, X } from "lucide-react"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { useIsMobile } from "@/lib/hooks/use-is-mobile"
import { AcademyTabs, CourseCapacity, FeeSummary, courseDateRange } from "./academy-ui"
import { AcademyPayments } from "./academy-payments"
import { StudentCard } from "./student-card"
import type { Course, CourseStudent } from "@/components/common/courses/course-types"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api"

type CourseDetailDrawerProps = {
  initialTab: "courses" | "students"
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
  initialTab,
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
  const isMobile = useIsMobile()
  const [search, setSearch] = useState("")
  const [courseImages, setCourseImages] = useState<NonNullable<Course["images"]>>([])
  const [loadingImages, setLoadingImages] = useState(false)
  const [zoomImage, setZoomImage] = useState<{ url: string; name: string } | null>(null)

  const courseId = course?.id
  useEffect(() => {
    let isMounted = true
    if (!courseId || !open) return

    async function loadImages() {
      try {
        setLoadingImages(true)
        const { data } = await api.get<{ data: { files: NonNullable<Course["images"]> } }>(`/api/courses/${courseId}/portfolio`)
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
  }, [courseId, open])

  if (!course || !open) return null

  const courseStudents = students.filter((s) => s.course_id === course.id)
  const query = search.trim().toLowerCase()
  const matches = courseStudents.filter((s) => s.name.toLowerCase().includes(query) || s.phone.includes(query))
  const payments = { onAddPayment, onDownloadReceipt, receiptDownloading }
  const maxSeats = course.max_students || null
  const seatsFilled = courseStudents.filter((student) => student.status !== "cancelled").length
  const isFull = maxSeats !== null && seatsFilled >= maxSeats

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <SheetContent
        side={isMobile ? "bottom" : "right"}
        className="w-full gap-0 overflow-hidden bg-white data-[side=bottom]:h-[88dvh] data-[side=bottom]:rounded-t-[28px] data-[side=right]:w-full md:max-w-xl"
      >
        {isMobile && <div className="mx-auto mt-3 h-1.5 w-12 shrink-0 rounded-full bg-slate-300" />}
        <SheetHeader className="shrink-0 px-5 pr-12">
          <SheetTitle className="line-clamp-2 break-words text-lg font-bold">{course.name}</SheetTitle>
          <SheetDescription>
            {[course.duration, courseDateRange(course), course.batch_timing].filter(Boolean).join(" · ")}
          </SheetDescription>
        </SheetHeader>
        <Tabs defaultValue={initialTab} className="min-h-0 flex-1 gap-4" onValueChange={() => setSearch("")}>
          <div className="shrink-0 px-4"><AcademyTabs detail /></div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <TabsContent value="courses" className="space-y-4 rounded-2xl border border-slate-100 bg-white p-4">
              <FeeSummary course total={course.fee} paid={course.total_collected ?? 0} pending={course.total_pending ?? 0} />
              <CourseCapacity count={seatsFilled} limit={maxSeats} detail />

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
                        <button
                          type="button"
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
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

            </TabsContent>
            <TabsContent value="students" className="space-y-3">
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <Input className="h-10 bg-white pl-10" placeholder="Search students…" aria-label="Search students" value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <Button disabled={isFull || !course.is_active} className="h-10 rounded-xl" onClick={() => onAddStudent(course)}>
                  <Plus /> Enroll
                </Button>
              </div>
              {!matches.length && <p className="py-8 text-center text-sm text-slate-500">{query ? "No matching students." : "No students enrolled yet."}</p>}
              {matches.map((student) => (
                <StudentCard key={student.id} student={student} onEdit={onEditStudent} onDelete={onDeleteStudent} {...payments} />
              ))}
            </TabsContent>
            <TabsContent value="payments">
              <AcademyPayments students={courseStudents} {...payments} />
            </TabsContent>
          </div>
        </Tabs>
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
      </SheetContent>
    </Sheet>
  )
}
