import assert from "node:assert/strict"
import test from "node:test"

import { emptyBookingForm } from "../components/common/bookings/booking-types.ts"
import {
  availablePackages,
  packageHistory,
  togglePackageService,
  balance,
  bookingCoverage,
  bookingServiceRows,
  type Sale,
} from "../components/common/services/package-coverage.ts"
import { validateBookingInput } from "../server/src/modules/bookings/booking-input.js"

const haircut = { id: 3, name: "Haircut", qty: 4, price: 500 }
const sale: Sale = {
  id: 12,
  customer_id: 7,
  template_id: 2,
  customer: "Sample",
  phone: "",
  notes: "",
  purchased: "2026-12-16",
  starts: "2026-12-16",
  expires: "2027-06-16",
  terms: {
    name: "Grooming",
    description: "",
    active: true,
    duration: 6,
    unit: "months",
    price: 1500,
    items: [haircut],
  },
  cancelled: false,
  price: 1500,
  events: [],
}
const form = {
  ...emptyBookingForm,
  customer_id: "7",
  booking_date: "2027-01-01",
  booking_address: "Studio",
  services: ["3", "9"],
}

test("new bookings send the only eligible package to the booking validator and leave other services billable", () => {
  const services = bookingServiceRows(bookingCoverage([sale], form))
  const result = validateBookingInput({ ...form, services })
  assert.deepEqual(result.data?.bookingFields.package_lines, { 3: { sale: 12, qty: 1, noShow: false } })
  assert.equal(services[1].sale, undefined)
})

test("regular payment and existing choices survive edits, overlapping packages require a choice", () => {
  const sales = [sale, { ...sale, id: 13 }]
  assert.equal(bookingCoverage(sales, form)[0].needsChoice, true)
  for (const source of [0, 12, 13]) {
    const line = bookingCoverage(sales, { ...form, packageSales: { 3: source } })[0]
    assert.equal(line.sale, source)
    assert.equal(line.needsChoice, false)
  }
})

test("quantity, validity, cancellation and customer ownership constrain automatic coverage", () => {
  const match = (changes: Partial<Sale>) => bookingCoverage([{ ...sale, ...changes }], form)[0].sale
  assert.equal(match({ starts: null, expires: null }), 12)
  assert.equal(match({ expires: form.booking_date }), 12)
  assert.equal(match({ expires: "2026-12-31" }), undefined)
  assert.equal(match({ starts: "2027-02-01" }), undefined)
  assert.equal(match({ cancelled: true }), undefined)
  assert.equal(match({ customer_id: 99 }), undefined)
  assert.equal(bookingCoverage([sale], { ...form, service_quantities: { 3: 5 } })[0].sale, undefined)
  assert.equal(bookingCoverage([sale], { ...form, status: "cancelled" })[0].sale, undefined)
})

test("booking completion consumes one reservation once, cancellation restores it and walk-ins use the same balance", () => {
  const reserved = {
    id: 1,
    kind: "Reserved",
    booking_id: 42,
    service_id: 3,
    visit: form.booking_date,
    quantity: 1,
    happened: "",
    method: "",
    amount: 0,
  }
  const events: Sale["events"] = [reserved]
  const purchase = { ...sale, events }
  assert.deepEqual(balance(purchase, haircut), { used: 0, reserved: 1, left: 3 })
  assert.equal(balance(purchase, haircut, 42).left, 4)
  events.unshift({ ...reserved, id: 3, kind: "Used" }, { ...reserved, id: 2, kind: "Released", quantity: -1 })
  assert.deepEqual(balance(purchase, haircut), { used: 1, reserved: 0, left: 3 })
  events.unshift({ ...reserved, id: 4, kind: "Released", quantity: -1 })
  assert.equal(balance(purchase, haircut).left, 4)
  events.unshift({ ...reserved, id: 5, kind: "Quick use", booking_id: null })
  assert.equal(balance(purchase, haircut).left, 3)
  assert.deepEqual(
    packageHistory(purchase).map((e) => e.kind),
    ["Quick use", "Released"]
  )
})

test("legacy booking history shows one current status per service and keeps independent events", () => {
  const event = {
    id: 1,
    kind: "Reserved",
    booking_id: 476,
    service_id: 3,
    quantity: 1,
    amount: 0,
    happened: "2026-12-16T10:00:00Z",
    method: "",
    visit: "2026-12-17",
  }
  const events = [
    { ...event, id: 8, booking_id: null, kind: "Quick use" },
    { ...event, id: 7, booking_id: 477 },
    { ...event, id: 6, service_id: 4 },
    { ...event, id: 5, kind: "Used" },
    { ...event, id: 4, kind: "Released", quantity: -1 },
    { ...event, id: 3 },
    { ...event, id: 2, kind: "Released", quantity: -1 },
    event,
  ]
  assert.deepEqual(
    packageHistory({ ...sale, events }).map((e) => e.id),
    [8, 7, 6, 5]
  )
  assert.equal(events.length, 8)
})

test("customer selection lists usable packages even before services are chosen", () => {
  const initial = { ...form, services: [] }
  assert.deepEqual(
    availablePackages(
      [sale, { ...sale, customer_id: 9 }, { ...sale, cancelled: true }, { ...sale, expires: "2026-12-31" }],
      initial
    ),
    [sale]
  )
  const picked = togglePackageService(initial, 12, "3", true)
  assert.deepEqual(picked.services, ["3"])
  const lines = bookingCoverage([sale], { ...picked, service_quantities: { "3": 2 } })
  assert.deepEqual(bookingServiceRows(lines), [{ service_id: 3, quantity: 2, sale: 12, noShow: false }])
  assert.equal(lines[0].choices[0].left - lines[0].quantity, 2)
  const removed = togglePackageService(picked, 12, "3", false)
  assert.deepEqual(removed.services, [])
  assert.deepEqual(removed.packageSales, {})
})

test("package picker resolves overlapping plans and keeps regular extras separate", () => {
  const sales = [sale, { ...sale, id: 14 }]
  const values = { ...form, selectedPackage: 14 }
  const lines = bookingCoverage(sales, values)
  assert.equal(lines[0].sale, 14)
  assert.equal(lines[0].needsChoice, false)
  assert.equal(lines[1].sale, undefined)
  const reassigned = togglePackageService(values, 12, "3", true)
  assert.equal(reassigned.services.length, 2)
  const rows = bookingServiceRows(bookingCoverage(sales, reassigned))
  assert.deepEqual(validateBookingInput({ ...form, services: rows }).data?.bookingFields.package_lines, {
    "3": { sale: 12, qty: 1, noShow: false },
  })
})
