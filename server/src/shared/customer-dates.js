export function todayInIndia(now = new Date()) {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
}

/** @param {unknown} value */
export function validCustomerDate(value, today = todayInIndia()) {
  if (value == null || value === "") return true
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) || value > today) return false
  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/** @param {{birth_date?: string|null, anniversary_date?: string|null}} input */
export function customerDates(input) {
  const today = todayInIndia()
  if (!validCustomerDate(input.birth_date, today)) return { error: "Enter a valid birth date on or before today." }
  if (!validCustomerDate(input.anniversary_date, today)) return { error: "Enter a valid anniversary on or before today." }
  // Preserve dates omitted by older clients while allowing explicit clears.
  return {
    data: {
      ...(input.birth_date !== undefined && { birth_date: input.birth_date || null }),
      ...(input.anniversary_date !== undefined && { anniversary_date: input.anniversary_date || null }),
    },
  }
}
