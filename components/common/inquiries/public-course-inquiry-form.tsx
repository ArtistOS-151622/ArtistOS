"use client"

import { useEffect, useState, type FormEvent } from "react"
import { format, parseISO } from "date-fns"
import { AlertCircle, CheckCircle2, GraduationCap, Loader2, Mail, MapPin, MessageCircle, UserRound } from "lucide-react"

import { FloatingInput, FloatingTextarea } from "@/components/common/shared/floating-input"
import { InternationalPhoneInput } from "@/components/common/shared/international-phone-input"
import { formatPrice } from "@/components/common/services/service-types"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { api, getErrorMessage, isApiError } from "@/lib/api"

type CourseFormResponse = {
  course: {
    name: string
    description: string | null
    duration: string
    fee: number
    batch_timing: string | null
    start_date: string | null
    services?: { id: number; service_name: string }[]
  }
  studio: string | null
}

export function PublicCourseInquiryForm({ formCode }: { formCode: string }) {
  const url = `/api/public/inquiry/course/${encodeURIComponent(formCode)}`
  const [details, setDetails] = useState<CourseFormResponse>()
  const [unavailable, setUnavailable] = useState("")
  const [phone, setPhone] = useState("")
  const [phoneValid, setPhoneValid] = useState(false)
  const [phoneError, setPhoneError] = useState("")
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    api.get<CourseFormResponse>(url, { signal: controller.signal })
      .then(({ data }) => setDetails(data))
      .catch((err) => {
        if (!controller.signal.aborted) setUnavailable(getErrorMessage(err, "Unable to load this inquiry link."))
      })
    return () => controller.abort()
  }, [url])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    if (!phoneValid) {
      setPhoneError("Enter a valid phone number for the selected country.")
      return
    }
    const fields = new FormData(event.currentTarget)
    setSubmitting(true)
    setError("")
    try {
      await api.post(url, { ...Object.fromEntries(fields), phone })
      setSubmitted(true)
      window.scrollTo({ top: 0 })
    } catch (err) {
      const message = getErrorMessage(err, "Unable to submit your inquiry. Please try again.")
      if (isApiError(err) && (err.code === "COURSE_FULL" || err.code === "COURSE_CLOSED" || err.status === 404)) {
        setUnavailable(message)
        window.scrollTo({ top: 0 })
      } else {
        setError(message)
      }
    } finally {
      setSubmitting(false)
    }
  }

  const course = details?.course

  return (
    <main className="flex min-h-screen justify-center bg-gradient-to-b from-slate-50 via-purple-50/30 to-slate-100 px-4 py-8 sm:py-14">
      <Card className="h-fit w-full max-w-xl rounded-3xl border-slate-200/80 bg-white shadow-xl shadow-purple-950/5">
        <CardContent className="min-w-0 px-5 sm:px-8">
          {unavailable ? (
            <div className="space-y-3 text-center" role="alert">
              <AlertCircle className="mx-auto size-8 text-amber-600" />
              <h1 className="text-xl font-bold text-slate-900">{unavailable}</h1>
            </div>
          ) : submitted ? (
            <div className="space-y-3 text-center" role="status">
              <CheckCircle2 className="mx-auto size-9 text-emerald-600" />
              <h1 className="text-xl font-bold text-slate-900">Inquiry submitted</h1>
              <p className="break-words text-sm text-slate-600">Your enrollment in {course?.name} is pending confirmation.</p>
            </div>
          ) : course ? (
            <>
              <header className="mb-6 space-y-3">
                <Badge className="bg-purple-50 text-[#7c3aed]">
                  <GraduationCap className="size-4" />
                  Course Inquiry
                </Badge>
                <div>
                  <h1 className="break-words text-2xl font-extrabold text-slate-900 sm:text-3xl">{course.name}</h1>
                  {details.studio && <p className="mt-1 break-words text-sm text-slate-600">{details.studio}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{course.duration}</Badge>
                  <Badge variant="outline">{formatPrice(course.fee)}</Badge>
                  {course.batch_timing && <Badge variant="outline">{course.batch_timing}</Badge>}
                  {course.start_date && <Badge variant="outline">Starts {format(parseISO(course.start_date), "d MMM yyyy")}</Badge>}
                </div>
                {course.description && <p className="whitespace-pre-wrap break-words text-sm text-slate-600">{course.description}</p>}
                {course.services && course.services.length > 0 && (
                  <div className="space-y-2">
                    <h2 className="text-sm font-semibold text-slate-700">Services taught</h2>
                    <ul className="flex flex-wrap gap-2">
                      {course.services.map((service) => (
                        <li key={service.id} className="max-w-full">
                          <Badge variant="outline" className="h-auto max-w-full whitespace-normal border-purple-200 bg-purple-50 text-[#7c3aed] [overflow-wrap:anywhere]">
                            {service.service_name}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </header>

              <form onSubmit={submit} className="grid min-w-0 gap-4 border-t border-slate-100 pt-5">
                <FloatingInput name="name" label="Full name" icon={<UserRound className="size-4" />} autoComplete="name" maxLength={150} disabled={submitting} required />
                <div className="grid min-w-0 gap-4 sm:grid-cols-2 sm:items-start">
                  <InternationalPhoneInput
                    id="course-inquiry-phone"
                    label="Phone number"
                    value={phone}
                    onChange={(value) => {
                      setPhone(value)
                      setPhoneError("")
                    }}
                    onValidityChange={setPhoneValid}
                    error={phoneError}
                    disabled={submitting}
                    required
                  />
                  <FloatingInput name="email" type="email" label="Email (optional)" icon={<Mail className="size-4" />} autoComplete="email" maxLength={150} disabled={submitting} containerClassName="sm:pt-5" />
                </div>
                <FloatingTextarea name="address" label="Address" icon={<MapPin className="size-4" />} autoComplete="street-address" rows={2} maxLength={300} disabled={submitting} required />
                <FloatingTextarea name="message" label="Message (optional)" icon={<MessageCircle className="size-4" />} rows={3} maxLength={2000} disabled={submitting} />
                {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
                <Button type="submit" disabled={submitting} className="h-11 w-full rounded-xl bg-[#7c3aed] font-bold text-white hover:bg-[#6d28d9] sm:w-auto sm:justify-self-end">
                  {submitting && <Loader2 className="size-4 animate-spin" />}
                  {submitting ? "Submitting…" : "Submit inquiry"}
                </Button>
              </form>
            </>
          ) : (
            <p className="flex items-center justify-center gap-2 py-4 text-sm text-slate-600" role="status">
              <Loader2 className="size-4 animate-spin text-[#7c3aed]" />
              Loading course inquiry…
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  )
}
