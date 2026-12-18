import { createDbClient } from "#src/integrations/supabase.js"
import { withFeeSummary } from "#src/modules/courses/students/students.service.js"
import { badRequest } from "#src/utils/api-error.js"

const PAGE_SIZE = 500

function validateDate(value) {
  if (!value) return
  const date = new Date(value)
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value) {
    throw badRequest("Use valid dates for the reporting period.")
  }
}

async function fetchRows(query) {
  const rows = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await query().order("id").range(offset, offset + PAGE_SIZE - 1)
    if (error) throw badRequest(error.message)
    rows.push(...data)
    if (data.length < PAGE_SIZE) return rows
  }
}

export async function academyReport(userId, { startDate, endDate }) {
  validateDate(startDate)
  validateDate(endDate)
  if (startDate && endDate && startDate > endDate) throw badRequest("Start date must be on or before end date.")

  const supabase = createDbClient()
  const [courses, students] = await Promise.all([
    fetchRows(() => supabase.from("courses")
      .select("id, name, start_date, is_active, max_students, fee")
      .eq("user_id", userId)),
    fetchRows(() => {
      let query = supabase.from("course_students")
        .select("id, course_id, name, phone, email, enrollment_date, status, total_fee, paid_fee, certificate_issued")
        .eq("user_id", userId)
      if (startDate) query = query.gte("enrollment_date", startDate)
      if (endDate) query = query.lte("enrollment_date", endDate)
      return query
    }),
  ])

  return { courses, students: students.map(withFeeSummary) }
}
