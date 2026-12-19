"use client"

import { useMemo, useState } from "react"
import useSWR from "swr"
import { useIsMobile } from "@/lib/hooks/use-is-mobile"
import {
  BookOpen,
  CreditCard,
  IndianRupee,
  Filter,
  GraduationCap,
  Plus,
  Search,
} from "lucide-react"
import { toast } from "sonner"

import type {
  Course,
  CourseFormValues,
  CourseLearnedService,
  CourseStats,
  CourseStudent,
  StudentFormValues,
} from "@/components/common/courses/course-types"
import {
  uploadCourseImagesWithProgress,
  type UploadProgressState,
} from "@/components/common/courses/course-upload-helper"
import { CourseCard } from "@/components/common/courses/course-card"
import { CourseForm } from "@/components/common/courses/course-form"
import { CourseDetailDrawer } from "@/components/common/courses/course-detail-drawer"
import { downloadCourseReceipt } from "@/components/common/courses/download-course-receipt"
import { StudentCard } from "@/components/common/courses/student-card"
import { StudentForm } from "@/components/common/courses/student-form"
import { StudentPaymentModal } from "@/components/common/courses/student-payment-modal"
import { AppModal } from "@/components/common/shared/app-modal"
import { ConfirmDialog } from "@/components/common/shared/confirm-dialog"
import { SkeletonCard } from "@/components/common/shared/skeleton-card"
import { HeaderPortal } from "@/components/common/dashboard/dashboard-header-context"
import { useGuardContext } from "@/components/common/subscription/subscription-guard-provider"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { AcademyPayments } from "./academy-payments"
import { AcademyTabs, rupees } from "./academy-ui"
import { Card } from "@/components/ui/card"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { api, getErrorMessage, isApiError } from "@/lib/api"
import { invalidateStorageInfo, useServices } from "@/lib/hooks/use-lookups"

type CoursesResponse = { courses?: Course[]; stats?: CourseStats }
type StudentsResponse = { students?: CourseStudent[] }

export function CourseManager() {
  const { isReadOnly } = useGuardContext()

  const catalogue = useSWR<CoursesResponse>("/api/courses")
  const roster = useSWR<StudentsResponse>("/api/courses/students")
  const courses = catalogue.data?.courses ?? []
  const students = roster.data?.students ?? []
  const loading = catalogue.isLoading || roster.isLoading
  const error = catalogue.error || roster.error
  // Services come from the shared cache (also used by the booking form) and
  // never change on this page, so they are no longer refetched after every save.
  const { services: artistServices } = useServices()
  const services: CourseLearnedService[] = useMemo(
    () =>
      artistServices.map((s) => ({
        id: s.id,
        service_name: s.service_name,
        duration_minutes: s.duration_minutes,
        price: Number(s.price),
      })),
    [artistServices]
  )
  const stats = catalogue.data?.stats ?? {
    total_courses: 0,
    total_students: 0,
    total_collected: 0,
    total_pending: 0,
  }
  const [formLoading, setFormLoading] = useState(false)
  const [receiptDownloading, setReceiptDownloading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState | null>(null)

  const [detailTab, setDetailTab] = useState<"courses" | "students">("courses")
  const [duplicate, setDuplicate] = useState<Course | null>(null)
  const [activeTab, setActiveTab] = useState<string>("courses")

  // Search & Filter state
  const [search, setSearch] = useState("")
  const [courseFilter, setCourseFilter] = useState("all")
  const [paymentFilter, setPaymentFilter] = useState("all")

  // Modals state
  const [courseModalOpen, setCourseModalOpen] = useState(false)
  const [editingCourse, setEditingCourse] = useState<Course | null>(null)
  const [deletingCourse, setDeletingCourse] = useState<Course | null>(null)

  const [studentModalOpen, setStudentModalOpen] = useState(false)
  const [editingStudent, setEditingStudent] = useState<CourseStudent | null>(null)
  const [deletingStudent, setDeletingStudent] = useState<CourseStudent | null>(null)
  const [paymentStudent, setPaymentStudent] = useState<CourseStudent | null>(null)
  const [preselectedCourse, setPreselectedCourse] = useState<Course | null>(null)

  const [selectedCourseDetail, setSelectedCourseDetail] = useState<Course | null>(null)

  const refresh = (includeStudents = true) =>
    Promise.all([catalogue.mutate(), includeStudents && roster.mutate()])

  // 1. Course Handlers
  const handleSaveCourse = async (values: CourseFormValues) => {
    if (isReadOnly) {
      toast.error("Your subscription has expired. Please upgrade to manage courses.")
      return
    }

    setFormLoading(true)
    const hasImagesToUpload = Boolean(values.images && values.images.length > 0)
    const hasImagesToDelete = Boolean(values.removed_image_ids && values.removed_image_ids.length > 0)

    if (hasImagesToUpload || hasImagesToDelete) {
      setUploadProgress({
        percentage: 10,
        message: "Saving course details...",
      })
    }

    try {
      const payload = {
        ...values,
        fee: Number(values.fee),
        max_students: values.max_students ? Number(values.max_students) : null,
      }
      const { data } = editingCourse
        ? await api.patch(`/api/courses/${editingCourse.id}`, payload)
        : await api.post("/api/courses", payload)

      const targetCourseId = editingCourse ? editingCourse.id : (data.course?.id ?? data.id)

      // 1. Delete removed images if any
      if (hasImagesToDelete && values.removed_image_ids) {
        setUploadProgress({
          percentage: 20,
          message: "Updating course images...",
        })
        await Promise.all(
          values.removed_image_ids.map(async (fileId) => {
            try {
              await api.delete(`/api/portfolio/files/${fileId}`)
            } catch (delErr) {
              console.error("Failed to delete removed course image:", delErr)
            }
          })
        )
      }

      // 2. Upload course images with real-time progress
      if (hasImagesToUpload && values.images && targetCourseId) {
        await uploadCourseImagesWithProgress(
          values.images,
          targetCourseId,
          setUploadProgress
        )
      }

      toast.success(editingCourse ? "Course updated successfully." : "Course created successfully.")
      const wasEditing = Boolean(editingCourse)
      setCourseModalOpen(false)
      setEditingCourse(null)
      setDuplicate(null)
      setUploadProgress(null)
      // Course images use storage quota.
      if (hasImagesToUpload || hasImagesToDelete) invalidateStorageInfo()
      // A new course has no students yet; an edit can change what student cards show.
      await refresh(wasEditing)
    } catch (err) {
      // Image-upload failures carry their own message; API failures come back as ApiError.
      toast.error(
        err instanceof Error && !isApiError(err) && err.message
          ? err.message
          : getErrorMessage(err, "Failed to save course.")
      )
      setUploadProgress(null)
    } finally {
      setFormLoading(false)
    }
  }

  const handleDeleteCourse = async () => {
    if (!deletingCourse) return
    if (isReadOnly) {
      toast.error("Your subscription has expired. Please upgrade to delete courses.")
      return
    }

    setFormLoading(true)
    try {
      await api.delete(`/api/courses/${deletingCourse.id}`)

      toast.success("Course deleted successfully.")
      setDeletingCourse(null)
      if (courseFilter === String(deletingCourse.id)) setCourseFilter("all")
      if (selectedCourseDetail?.id === deletingCourse.id) {
        setSelectedCourseDetail(null)
      }
      // Its students are deleted with it (ON DELETE CASCADE).
      await refresh()
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete course."))
    } finally {
      setFormLoading(false)
    }
  }

  // 2. Student Handlers
  const handleSaveStudent = async (values: StudentFormValues) => {
    if (isReadOnly) {
      toast.error("Your subscription has expired. Please upgrade to enroll students.")
      return
    }

    setFormLoading(true)
    try {
      const payload = {
        ...values,
        course_id: Number(values.course_id),
        total_fee: Number(values.total_fee),
        paid_fee: Number(values.paid_fee),
      }
      const { data: { student } } = editingStudent
        ? await api.patch<{ student: CourseStudent }>(`/api/courses/students/${editingStudent.id}`, payload)
        : await api.post<{ student: CourseStudent }>("/api/courses/students", payload)

      toast.success(editingStudent ? "Student record updated." : "Student enrolled successfully.")
      setStudentModalOpen(false)
      setEditingStudent(null)
      setPreselectedCourse(null)
      const newlyPaid = student.payment_status === "full_paid" && editingStudent?.payment_status !== "full_paid"
      await Promise.all([
        refresh(),
        newlyPaid && downloadCourseReceipt(student.id),
      ])
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save student."))
    } finally {
      setFormLoading(false)
    }
  }

  const handleDownloadReceipt = async (student: CourseStudent) => {
    if (receiptDownloading || student.payment_status !== "full_paid") return
    setReceiptDownloading(true)
    try {
      await downloadCourseReceipt(student.id)
    } finally {
      setReceiptDownloading(false)
    }
  }

  const handleRecordPayment = async (studentId: number, addAmount: number) => {
    if (isReadOnly) {
      toast.error("Your subscription has expired. Please upgrade to record payments.")
      return
    }

    setFormLoading(true)
    try {
      const { data: { student } } = await api.patch<{ student: CourseStudent }>(
        `/api/courses/students/${studentId}`, { add_payment: addAmount }
      )

      toast.success("Payment recorded successfully.")
      setPaymentStudent(null)
      await Promise.all([
        refresh(),
        student.payment_status === "full_paid" && downloadCourseReceipt(student.id),
      ])
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to record installment payment."))
    } finally {
      setFormLoading(false)
    }
  }

  const handleDeleteStudent = async () => {
    if (!deletingStudent) return
    if (isReadOnly) {
      toast.error("Your subscription has expired. Please upgrade to manage students.")
      return
    }

    setFormLoading(true)
    try {
      await api.delete(`/api/courses/students/${deletingStudent.id}`)

      toast.success("Student removed successfully.")
      setDeletingStudent(null)
      await refresh()
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to delete student record."))
    } finally {
      setFormLoading(false)
    }
  }

  // Filtered lists
  const isCourses = activeTab === "courses"
  const filtered = courseFilter !== "all" || paymentFilter !== "all"
  const filteredCourses = courses.filter((c) => {
    const full = !!c.max_students && (c.students_count ?? 0) >= c.max_students
    const status = !c.is_active ? "inactive" : full ? "full" : "active"
    return (courseFilter === "all" || status === courseFilter) && c.name.toLowerCase().includes(search.trim().toLowerCase())
  })

  const filteredStudents = students.filter((s) => {
    const matchesSearch =
      !search.trim() ||
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.phone.includes(search) ||
      (s.course?.name || "").toLowerCase().includes(search.toLowerCase())

    const matchesCourse = courseFilter === "all" || String(s.course_id) === courseFilter
    const matchesPayment = paymentFilter === "all" || (s.total_fee === 0 ? paymentFilter === "free" : s.payment_status === paymentFilter)

    return matchesSearch && matchesCourse && matchesPayment
  })

  function writable() {
    if (isReadOnly) toast.error("Your subscription has expired. Please upgrade to make changes.")
    return !isReadOnly
  }

  function enroll(course: Course | null) {
    if (!writable()) return
    setSelectedCourseDetail(null)
    setEditingStudent(null)
    setPreselectedCourse(course)
    setStudentModalOpen(true)
  }

  const payments = {
    receiptDownloading,
    onDownloadReceipt: handleDownloadReceipt,
    onAddPayment: (student: CourseStudent) => {
      if (!writable()) return
      setSelectedCourseDetail(null)
      setPaymentStudent(student)
    },
  }
  const studentActions = {
    ...payments,
    onEdit: (student: CourseStudent) => {
      if (!writable()) return
      setSelectedCourseDetail(null)
      setEditingStudent(student)
      setStudentModalOpen(true)
    },
    onDelete: (student: CourseStudent) => {
      if (!writable()) return
      setSelectedCourseDetail(null)
      setDeletingStudent(student)
    },
  }
  const grid = "grid min-w-0 items-start gap-3.5 md:grid-cols-2 xl:grid-cols-3"
  const available = courses.filter((c) => c.is_active && (!c.max_students || (c.students_count ?? 0) < c.max_students))
  const metrics = [
    { label: "Courses", value: stats.total_courses, icon: BookOpen, color: "bg-violet-50 text-violet-600" },
    { label: "Students", value: stats.total_students, icon: GraduationCap, color: "bg-blue-50 text-blue-600" },
    { label: "Collected", value: rupees(stats.total_collected), icon: IndianRupee, color: "bg-emerald-50 text-emerald-700" },
    { label: "Pending", value: rupees(stats.total_pending), icon: CreditCard, color: "bg-amber-50 text-amber-700" },
  ]

  const mobile = useIsMobile()
  const searchField = (
    <div className="relative min-w-0 flex-1 md:min-w-48 xl:w-60">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
      <Input
        value={search}
        aria-label={isCourses ? "Search courses" : "Search students"}
        placeholder={isCourses ? "Search courses…" : mobile ? "Search students…" : "Name, phone or course…"}
        onChange={(event) => setSearch(event.target.value)}
        className="h-11 w-full rounded-xl border-slate-200 bg-white pl-10 text-sm shadow-sm"
      />
    </div>
  )
  const courseOptions = isCourses
    ? [["all", "All courses"], ["active", "Active"], ["full", "Full"], ["inactive", "Inactive"]]
    : [["all", "All courses"], ...courses.map((c) => [String(c.id), c.name])]
  const feeOptions = [
    ["all", "All fees"], ["full_paid", "Fully paid"], ["partial", "Partial"], ["unpaid", "Unpaid"], ["free", "No fee"],
  ]
  const filters = [
    { label: isCourses ? "Course status" : "Course", value: courseFilter, change: setCourseFilter, options: courseOptions },
    ...(isCourses ? [] : [{ label: "Payment status", value: paymentFilter, change: setPaymentFilter, options: feeOptions }]),
  ].map(({ label, value, change, options }) => ({
    label,
    selected: options.find(([id]) => id === value)?.[1] ?? label,
    menu: (
      <DropdownMenuRadioGroup value={value} onValueChange={change}>
        {options.map(([id, name]) => (
          <DropdownMenuRadioItem key={id} value={id}>
            <span className="break-words">{name}</span>
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    ),
  }))

  return (
    <div className="min-w-0 space-y-4">
      <HeaderPortal
        search={mobile ? searchField : null}
        actions={
          <div className="flex shrink-0 items-center gap-2">
            {mobile && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={filtered ? "Filters applied" : "Filters"}
                  className={`inline-flex size-11 items-center justify-center rounded-2xl border text-violet-600 shadow-sm ${filtered ? "border-violet-300 bg-violet-100" : "border-slate-100 bg-white"}`}
                >
                  <Filter className="size-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 rounded-2xl p-1.5">
                  {filters.slice().reverse().map(({ label, menu }, index) => (
                    <DropdownMenuGroup key={label}>
                      {index > 0 && <DropdownMenuSeparator />}
                      <DropdownMenuLabel>{label}</DropdownMenuLabel>
                      {menu}
                    </DropdownMenuGroup>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <Button
              aria-label={isCourses ? "New course" : "Enroll student"}
              className="h-11 rounded-2xl px-3 text-xs sm:px-4 sm:text-sm"
              disabled={!isCourses && !available.length}
              onClick={() => {
                if (!isCourses) return enroll(null)
                if (!writable()) return
                setEditingCourse(null)
                setDuplicate(null)
                setCourseModalOpen(true)
              }}
            >
              <Plus />
              <span className="sm:hidden">{isCourses ? "New" : "Enroll"}</span>
              <span className="hidden sm:inline">{isCourses ? "New course" : "Enroll student"}</span>
            </Button>
          </div>
        }
      />
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{getErrorMessage(error, "Unable to load academy data.")}</p>}
      <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
        {metrics.map(({ label, value, icon: Icon, color }) => (
          <Card key={label} className="min-w-0 flex-row items-center justify-between gap-1 rounded-2xl border-white/80 bg-white/90 p-3 shadow-sm sm:p-4">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500">{label}</p>
              <p className="mt-1 text-base font-bold tracking-tight text-slate-900 tabular-nums [overflow-wrap:anywhere] sm:text-xl">{loading ? "—" : value}</p>
            </div>
            <span className={`hidden size-9 shrink-0 place-items-center rounded-xl min-[420px]:grid ${color}`}><Icon className="size-5" /></span>
          </Card>
        ))}
      </div>
      <Tabs value={activeTab} onValueChange={(tab) => {
        setActiveTab(String(tab))
        setSearch("")
        setCourseFilter("all")
        setPaymentFilter("all")
      }} className="min-w-0 gap-4">
        <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="sm:w-fit"><AcademyTabs /></div>
          {!mobile && (
            <div className="flex min-w-0 items-center gap-2">
              {searchField}
              {(!isCourses || filtered) && filters.map(({ label, selected, menu }) => (
                <DropdownMenu key={label}>
                  <DropdownMenuTrigger
                    aria-label={`${label}: ${selected}`}
                    className="inline-flex h-11 max-w-40 items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
                  >
                    {label !== "Payment status" && <Filter className="size-4 shrink-0 text-slate-400" />}
                    <span className="truncate">{selected}</span>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">{menu}</DropdownMenuContent>
                </DropdownMenu>
              ))}
            </div>
          )}
        </div>
        {loading ? (
          <div className={grid}><SkeletonCard /><SkeletonCard /><SkeletonCard /></div>
        ) : (
          <>
            <TabsContent value="courses">
              {!filteredCourses.length && <Card className="p-8 text-center text-sm text-slate-500">{search || filtered ? "No matching courses." : "Create a course to start enrolling students."}</Card>}
              <div className={grid}>
                {filteredCourses.map((course) => (
                  <CourseCard
                    key={course.id}
                    course={course}
                    onViewDetails={(c, tab) => {
                      setDetailTab(tab)
                      setSelectedCourseDetail(c)
                    }}
                    onDuplicate={(c) => {
                      if (!writable()) return
                      setEditingCourse(null)
                      setDuplicate({ ...c, name: c.name + " copy" })
                      setCourseModalOpen(true)
                    }}
                    onEdit={(c) => {
                      if (!writable()) return
                      setDuplicate(null)
                      setEditingCourse(c)
                      setCourseModalOpen(true)
                    }}
                    onDelete={(c) => { if (writable()) setDeletingCourse(c) }}
                    onAddStudent={enroll}
                  />
                ))}
              </div>
            </TabsContent>
            <TabsContent value="students">
              {!filteredStudents.length && <Card className="p-8 text-center text-sm text-slate-500">{courses.length ? "No matching students." : "Create a course before enrolling students."}</Card>}
              <div className={grid}>
                {filteredStudents.map((student) => <StudentCard key={student.id} student={student} {...studentActions} />)}
              </div>
            </TabsContent>
            <TabsContent value="payments">
              <AcademyPayments students={filteredStudents} {...payments} />
            </TabsContent>
          </>
        )}
      </Tabs>

      {/* Modal: Course Add / Edit */}
      <AppModal
        open={courseModalOpen}
        onClose={() => {
          setCourseModalOpen(false)
          setEditingCourse(null)
          setUploadProgress(null)
        }}
        title={editingCourse ? "Edit Course" : duplicate ? "Duplicate Course" : "Create New Course"}
      >
        <CourseForm
          initialData={editingCourse}
          duplicate={duplicate}
          availableServices={services}
          onSubmit={handleSaveCourse}
          onCancel={() => {
            setCourseModalOpen(false)
            setEditingCourse(null)
            setUploadProgress(null)
          }}
          loading={formLoading}
          uploadProgress={uploadProgress}
        />
      </AppModal>

      {/* Modal: Student Add / Edit */}
      <AppModal
        open={studentModalOpen}
        onClose={() => {
          setStudentModalOpen(false)
          setEditingStudent(null)
          setPreselectedCourse(null)
        }}
        title={editingStudent ? "Edit Student Record" : "Enroll Student"}
      >
        <StudentForm
          initialData={editingStudent}
          courses={editingStudent ? courses : available}
          preselectedCourseId={preselectedCourse?.id || null}
          onSubmit={handleSaveStudent}
          onCancel={() => {
            setStudentModalOpen(false)
            setEditingStudent(null)
            setPreselectedCourse(null)
          }}
          loading={formLoading}
        />
      </AppModal>

      {/* Modal: Log Payment Installment */}
      <AppModal
        open={!!paymentStudent}
        onClose={() => setPaymentStudent(null)}
        title="Record Installment Payment"
      >
        {paymentStudent && (
          <StudentPaymentModal
            student={paymentStudent}
            onSavePayment={handleRecordPayment}
            onCancel={() => setPaymentStudent(null)}
            loading={formLoading}
          />
        )}
      </AppModal>

      {/* Drawer: Course Detail & Dedicated Student Roster */}
      <CourseDetailDrawer
        key={selectedCourseDetail?.id}
        course={selectedCourseDetail}
        students={students}
        initialTab={detailTab}
        {...payments}
        open={!!selectedCourseDetail}
        onClose={() => setSelectedCourseDetail(null)}
        onAddStudent={enroll}
        onEditStudent={studentActions.onEdit}
        onDeleteStudent={studentActions.onDelete}
      />

      {/* Dialog: Delete Course Confirm */}
      <ConfirmDialog
        open={!!deletingCourse}
        onCancel={() => setDeletingCourse(null)}
        title="Delete Course?"
        description={`Are you sure you want to delete "${deletingCourse?.name}"? All enrolled student records under this course will also be removed.`}
        confirmText="Delete Course"
        loading={formLoading}
        onConfirm={handleDeleteCourse}
      />

      {/* Dialog: Delete Student Confirm */}
      <ConfirmDialog
        open={!!deletingStudent}
        onCancel={() => setDeletingStudent(null)}
        title="Delete Student Record?"
        description={`Are you sure you want to remove "${deletingStudent?.name}" from this course?`}
        confirmText="Delete Student"
        loading={formLoading}
        onConfirm={handleDeleteStudent}
      />
    </div>
  )
}
