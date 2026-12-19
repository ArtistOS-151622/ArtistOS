import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns"
import type { Course } from "./course-types"

// The stored duration counts both the first and last day.
export function courseDuration(start: string, end: string) {
  if (!start || !end || end < start) return ""
  const days = differenceInCalendarDays(parseISO(end), parseISO(start)) + 1
  return days === 1 ? "1 Day" : `${days} Days`
}

export function courseEndDate(course?: Course | null) {
  const days = course?.duration.match(/^([1-9]\d{0,6}) days?$/i)
  if (!course?.start_date || !days) return ""
  return format(addDays(parseISO(course.start_date), Number(days[1]) - 1), "yyyy-MM-dd")
}
