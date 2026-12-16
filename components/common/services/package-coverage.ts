import type { BookingFormValues } from "../bookings/booking-types"

export type Item = { id: number; name: string; qty: number | null; price: number }
export type Plan = {
  id?: number
  name: string
  description: string
  items: Item[]
  duration: number
  unit: string
  price: number
  active: boolean
}
type Entry = {
  id: number
  kind: string
  service_id: number
  booking_id: number | null
  amount: number
  method: string
  quantity: number
  happened: string
  visit: string
}
export type Sale = {
  id: number
  terms: Plan
  template_id: number
  customer_id: number
  phone: string
  customer: string
  purchased: string
  starts: string | null
  expires: string | null
  cancelled: boolean
  price: number
  events: Entry[]
  notes: string
}
// The API returns newest IDs first. Collapse legacy release/reserve pairs for display only.
export function packageHistory(sale: Sale) {
  const seen = new Set<string>()
  return sale.events
    .filter((event) => {
      if (event.booking_id == null || event.service_id == null) return true
      const key = event.booking_id + ":" + event.service_id
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => Date.parse(b.happened) - Date.parse(a.happened))
}

export function due(s: Sale) {
  return Math.round((s.price - s.events.reduce((sum, e) => sum + e.amount, 0)) * 100) / 100
}
export function balance(s: Sale, item: Item, exclude?: number) {
  const events = s.events.filter((e) => e.service_id === item.id && e.booking_id !== exclude)
  const total = events.reduce((n, e) => n + e.quantity, 0)
  const reserved = Array.from(new Set(events.map((e) => e.booking_id))).reduce<number>((n, b) => {
    const row = events.find((e) => e.booking_id === b)
    return n + (row?.kind === "Reserved" ? row.quantity : 0)
  }, 0)
  return { used: total - reserved, reserved, left: item.qty === null ? Infinity : item.qty - total }
}

// Zero is an explicit regular payment. Only an unset source may default to a package.
export function bookingCoverage(sales: Sale[], values: BookingFormValues) {
  return values.services.map((id) => {
    const quantity = values.service_quantities[id] ?? 1
    const selected = values.packageSales?.[id]
    const date = values.booking_date
    const choices = sales.flatMap((s) => {
      if (String(s.customer_id) !== values.customer_id) return []
      const item = s.terms.items.find((i) => String(i.id) === id)
      if (!item) return []
      const { left } = balance(s, item, values.packageBooking)
      const eligible =
        !s.cancelled &&
        left >= quantity &&
        (!date || (date >= (s.starts ?? s.purchased) && (!s.expires || date <= s.expires)))
      if ((!eligible || !date) && s.id !== selected) return []
      const remaining = left === Infinity ? "Unlimited" : left + " left"
      const unpaid = due(s)
      return [
        {
          id: s.id,
          left,
          eligible,
          label:
            s.terms.name + " #" + s.id + " · " + remaining + (unpaid > 0 ? " · ₹" + unpaid + " due" : ""),
        },
      ]
    })
    const auto = selected === undefined && values.status !== "cancelled"
    const preferred = choices.find((option) => option.id === values.selectedPackage)
    const sale =
      selected ?? (auto ? preferred?.id ?? (choices.length === 1 ? choices[0].id : undefined) : undefined)
    return {
      service_id: Number(id),
      quantity,
      sale,
      choices,
      needsChoice: auto && !preferred && choices.length > 1,
      noShow: values.status === "cancelled" && !!values.chargeNoShow,
    }
  })
}
export type ServiceCoverage = ReturnType<typeof bookingCoverage>[number]
export function bookingServiceRows(lines: ServiceCoverage[]) {
  return lines.map(({ service_id, quantity, sale, noShow }) => ({ service_id, quantity, sale, noShow }))
}
export type BookingServiceRows = ReturnType<typeof bookingServiceRows>

export function availablePackages(sales: Sale[], values: BookingFormValues) {
  const date = values.booking_date
  return sales.filter(
    (s) =>
      !s.cancelled &&
      String(s.customer_id) === values.customer_id &&
      (!date || (date >= (s.starts ?? s.purchased) && (!s.expires || date <= s.expires))) &&
      s.terms.items.some((item) => balance(s, item, values.packageBooking).left > 0)
  )
}

// Use the booking's single service row even when it was already selected at regular price.
export function togglePackageService(
  values: BookingFormValues,
  sale: number,
  id: string,
  checked: boolean
): BookingFormValues {
  const packageSales = { ...values.packageSales }
  const service_quantities = { ...values.service_quantities }
  const services = values.services.filter((key) => key !== id)
  if (checked) {
    packageSales[id] = sale
    service_quantities[id] ??= 1
    services.push(id)
  } else {
    delete packageSales[id]
    delete service_quantities[id]
  }
  return { ...values, packageSales, services, service_quantities }
}
