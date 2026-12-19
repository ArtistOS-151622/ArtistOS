import { createDbClient } from "#src/integrations/supabase.js"
import { withFeeSummary } from "#src/modules/courses/students/students.service.js"
import { fetchRows, validatePeriod } from "./report-queries.js"

export async function academyReport(userId, { startDate, endDate }) {
  validatePeriod(startDate, endDate)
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
