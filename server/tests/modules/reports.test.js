import assert from "node:assert/strict"
import { mock, test } from "node:test"

const period = { startDate: "2026-01-01", endDate: "2026-01-31" }
const booking = {
  id: 1, user_id: 7, booking_date: period.startDate, status: "confirmed",
  booking_services: [{ quantity: 2, unit_price: 100.25 }],
  booking_payments: [{ amount: 50.25 }],
}
const cancelled = { ...booking, id: 2, status: "cancelled", booking_date: period.endDate }
const outside = { ...booking, id: 3, booking_date: "2026-02-01" }
const bookings = [booking, cancelled, outside]
const tables = {
  customers: [
    { id: 1, user_id: 7, customer_name: "Patel, R", bookings },
    { id: 2, user_id: 7, customer_name: "Other", bookings: [outside] },
    { id: 3, user_id: 8, customer_name: "Other artist", bookings },
  ],
  services: [{ id: 1, user_id: 7, service_name: "Haircut", booking_services: bookings.map((b) => ({ ...b.booking_services[0], booking: b })) }],
  booking_payments: [
    { id: 3, user_id: 7, booking: cancelled, payment_date: "2026-03-01", payment_type: "Advance", amount: 50.25 },
    { id: 1, user_id: 7, booking: outside, payment_date: period.endDate, payment_type: "Advance", amount: 100 },
    { id: 2, user_id: 7, booking, payment_date: "2026-02-02", payment_type: "Installment", amount: 50.25 },
  ],
  bookings,
}

function from(table) {
  let rows = tables[table]
  return {
    select() { return this },
    order() { return this },
    eq(key, value) { rows = rows.filter((row) => row[key] === value); return this },
    neq(key, value) { rows = rows.filter((row) => row[key] !== value); return this },
    gte(key, value) { rows = rows.filter((row) => row[key] >= value); return this },
    lte(key, value) { rows = rows.filter((row) => row[key] <= value); return this },
    range(start, end) { return { data: rows.slice(start, end + 1) } },
  }
}

mock.module("#src/integrations/supabase.js", { namedExports: { createDbClient: () => ({ from }) } })
const { customersReport, servicesReport, paymentsReport } = await import("#src/modules/reports/reports.service.js")
const { fetchRows } = await import("#src/modules/reports/report-queries.js")

test("customer totals, last booking and history use the same period", async () => {
  const { customers, totals } = await customersReport(7, period)
  assert.equal(customers.length, 1)
  assert.equal(customers[0].last_booking_date, period.endDate)
  assert.deepEqual(customers[0].bookings.map((b) => b.id), [2, 1])
  assert.deepEqual(customers[0].bookings.map(({ billed, paid, due }) => [billed, paid, due]), [[0, 50.25, 0], [200.5, 50.25, 150.25]])
  assert.equal(totals.total_billed, 200.5)
  assert.equal(totals.total_paid, 100.5)
  assert.equal(totals.balance_due, 150.25)
  assert.equal((await customersReport(7, { search: "patel, r" })).customers.length, 1)
})

test("cancelled bookings do not generate service revenue", async () => {
  const { totals, services } = await servicesReport(7, period)
  assert.equal(totals.total_revenue, 200.5)
  assert.equal(services[0].recent_bookings.length, 1)
})

test("collection dates and booking dates are filtered independently", async () => {
  const { totals, pending_bookings } = await paymentsReport(7, { ...period, view: "pending" })
  assert.equal(totals.total_collected, 100)
  assert.equal(totals.total_pending, 150.25)
  assert.deepEqual(pending_bookings.map((row) => row.booking_id), [1])
})

test("cancelled bookings retain payment receipts without adding a bill", async () => {
  const { payments } = await paymentsReport(7, { startDate: "2026-03-01" })
  assert.equal(payments[0].total_billed, 0)
  assert.equal(payments[0].amount, 50.25)
})

test("invalid report periods are rejected", async () => {
  await assert.rejects(customersReport(7, { startDate: "2026-02-30" }), { status: 400 })
  await assert.rejects(servicesReport(7, { ...period, endDate: "2025-12-31" }), { status: 400 })
})

test("large reports include rows beyond the first database page", async () => {
  const rows = Array.from({ length: 1101 }, (_, id) => ({ id }))
  const result = await fetchRows(() => ({ order() { return this }, range: (a, b) => ({ data: rows.slice(a, b + 1) }) }))
  assert.deepEqual(result, rows)
})
