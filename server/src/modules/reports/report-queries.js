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

export async function fetchRows(query) {
  const rows = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await query().order("id").range(offset, offset + PAGE_SIZE - 1)
    if (error) throw badRequest(error.message)
    rows.push(...data)
    if (data.length < PAGE_SIZE) return rows
  }
}

export function validatePeriod(startDate, endDate) {
  validateDate(startDate)
  validateDate(endDate)
  if (startDate && endDate && startDate > endDate) throw badRequest("Start date must be on or before end date.")
}
