import { createAdminClient } from "#src/integrations/supabase.js"
import { getInquiryForUser, formatInquiry } from "#src/modules/inquiries/queries.js"
import { normalizeE164Phone } from "#src/shared/phone.js"
import { assertWritable, checkIsReadOnly } from "#src/shared/subscription/read-only.js"
import { ApiError, badRequest, notFound } from "#src/utils/api-error.js"

const FORM_CLOSED = "This course is not accepting inquiries right now."
const COURSE_FULL = "This course is currently full."
const CODE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const trimmed = (value) => typeof value === "string" ? value.trim() : ""

function writeError(error) {
  const status = Number(error.code?.match(/^PT(4\d\d)$/)?.[1])
  if (status) {
    const code = ["COURSE_FULL", "COURSE_CLOSED"].includes(error.details) ? error.details : undefined
    return new ApiError(status, error.message, { code })
  }
  return new ApiError(500, "Unable to save the course inquiry. Please try again.", { cause: error })
}

function validateApplication(body) {
  const customer_name = trimmed(body.name)
  const phone = normalizeE164Phone(body.phone)
  const address = trimmed(body.address)
  const email = trimmed(body.email) || null
  const message = trimmed(body.message) || null

  if (!customer_name || customer_name.length > 150) throw badRequest("Enter a name of up to 150 characters.")
  if (!phone) throw badRequest("Enter a valid phone number including the country code.")
  if (!address || address.length > 300) throw badRequest("Enter an address of up to 300 characters.")
  if (email && (email.length > 150 || !EMAIL_PATTERN.test(email))) throw badRequest("Enter a valid email address.")
  if (message && message.length > 2000) throw badRequest("Keep your message to 2,000 characters or fewer.")

  return { applicant: { customer_name, phone, address, email }, message }
}

async function findCourse(supabase, code) {
  if (!CODE_PATTERN.test(code)) throw notFound("Course inquiry link not found.")
  const { data, error } = await supabase
    .from("courses")
    .select(`
      id, user_id, is_active, max_students, name, description, duration, fee, batch_timing, start_date,
      owner:users(studio_name, artist_name),
      course_services(service:services(id, user_id, service_name))
    `)
    .eq("inquiry_form_code", code)
    .maybeSingle()

  if (error) throw new ApiError(500, "Unable to load the course inquiry.", { cause: error })
  if (!data) throw notFound("Course inquiry link not found.")
  if (!data.is_active || await checkIsReadOnly(supabase, data.user_id)) {
    throw new ApiError(403, FORM_CLOSED, { code: "COURSE_CLOSED" })
  }
  return data
}

export async function getPublicCourseForm(code) {
  const supabase = createAdminClient()
  const course = await findCourse(supabase, code)
  if (course.max_students !== null) {
    const { count, error } = await supabase.from("course_students")
      .select("id", { count: "exact", head: true }).eq("course_id", course.id).neq("status", "cancelled")
    if (error) throw new ApiError(500, "Unable to check course availability.", { cause: error })
    if (count >= course.max_students) throw new ApiError(409, COURSE_FULL, { code: "COURSE_FULL" })
  }

  const { name, description, duration, fee, batch_timing, start_date, owner } = course
  const services = (course.course_services ?? [])
    .map(({ service }) => service)
    .filter((service) => service?.user_id === course.user_id)
    .map(({ id, service_name }) => ({ id, service_name }))

  return {
    course: { name, description, duration, fee, batch_timing, start_date, services },
    studio: owner?.studio_name || owner?.artist_name,
  }
}

export async function submitPublicCourseInquiry(code, body) {
  const { applicant, message } = validateApplication(body)
  const supabase = createAdminClient()
  await findCourse(supabase, code)
  const { data, error } = await supabase.rpc("submit_course_inquiry", {
    p_code: code,
    p_applicant: applicant,
    p_message: message,
  })
  if (error) throw writeError(error)
  return { inquiry: { id: data, status: "new" } }
}

function parseFee(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 99_999_999.99) {
    throw badRequest("Enter a valid fee amount.")
  }
  return Math.round(value * 100) / 100
}

export async function enrollCourseInquiry(userId, inquiryId, body) {
  const date = trimmed(body.enrollment_date)
  const parsed = new Date(date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith("0000") ||
      !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw badRequest("Choose a valid enrollment date.")
  }
  const totalFee = parseFee(body.total_fee)
  const paidFee = parseFee(body.paid_fee)
  if (paidFee > totalFee) throw badRequest("Paid fee cannot exceed the total fee.")

  const supabase = createAdminClient()
  await assertWritable(supabase, userId, "Your subscription has expired. Please upgrade to enroll students.")
  const { error } = await supabase.rpc("enroll_course_inquiry", {
    p_user_id: userId,
    p_inquiry_id: inquiryId,
    p_date: date,
    p_total_fee: totalFee,
    p_paid_fee: paidFee,
  })
  if (error) throw writeError(error)

  const result = await getInquiryForUser(supabase, inquiryId, userId)
  if (result.error || !result.data) throw new ApiError(500, "Unable to reload the enrolled inquiry.", { cause: result.error })
  return { inquiry: formatInquiry(result.data) }
}
