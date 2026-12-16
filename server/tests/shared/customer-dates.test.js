import assert from "node:assert/strict"
import test from "node:test"
import { customerDates, todayInIndia, validCustomerDate } from "#src/shared/customer-dates.js"

test("today rolls over at midnight in India", () => {
  assert.equal(todayInIndia(new Date("2026-12-31T18:29:59Z")), "2026-12-31")
  assert.equal(todayInIndia(new Date("2026-12-31T18:30:00Z")), "2027-01-01")
})

test("accepts leap days and rejects invalid or future dates", () => {
  const today = "2024-02-29"
  assert.equal(validCustomerDate(today, today), true)
  for (const value of ["2023-02-29", "2024-03-01", "2024-2-1", 123, "invalid"]) {
    assert.equal(validCustomerDate(value, today), false)
  }
})

test("omitted dates are preserved and blank fields cleared", () => {
  assert.deepEqual(customerDates({}).data, {})
  assert.deepEqual(customerDates({ birth_date: "", anniversary_date: null }).data,
    { birth_date: null, anniversary_date: null })
  assert.ok(customerDates({ anniversary_date: "2021-02-30" }).error)
})
