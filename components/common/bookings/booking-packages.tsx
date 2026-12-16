"use client"

import { todayInIndia } from "@/server/src/shared/customer-dates"
import { Package, Scissors } from "lucide-react"
import { FormDropdown } from "@/components/common/shared/form-dropdown"
import { FloatingDropdown } from "@/components/common/shared/floating-dropdown"
import { DropdownMenuCheckboxItem } from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { usePackages } from "../services/package-data"
import {
  availablePackages,
  balance,
  due,
  togglePackageService,
  type Sale,
  type ServiceCoverage,
} from "../services/package-coverage"
import type { Booking, BookingFormValues } from "./booking-types"

export function BookingPackages({
  sales,
  values,
  lines,
  onChange,
  disabled,
}: {
  sales: Sale[]
  values: BookingFormValues
  lines: ServiceCoverage[]
  onChange: (next: BookingFormValues) => void
  disabled: boolean
}) {
  const available = availablePackages(
    sales,
    values.booking_date ? values : { ...values, booking_date: todayInIndia() }
  )
  if (!sales.length) return null
  if (!available.length)
    return (
      <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
        This customer has packages, but none have visits available for this date.
      </p>
    )
  const selected =
    available.find((s) => s.id === values.selectedPackage) ??
    (available.length === 1 ? available[0] : undefined)
  const included = selected?.terms.items ?? []
  const selectedNames = included
    .filter((i) => lines.some((l) => l.service_id === i.id && l.sale === selected?.id))
    .map((i) => i.name)
  return (
    <section className="space-y-4 rounded-2xl border border-violet-100 bg-violet-50/50 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-violet-900">
        <Package className="size-4" />
        {available.length === 1 ? "1 package available" : available.length + " packages available"}
      </h3>
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
        <FormDropdown
          label="Customer package"
          icon={<Package className="size-4" />}
          disabled={disabled}
          containerClassName={selected ? "min-w-0" : "min-w-0 md:col-span-2"}
          options={available.map((s) => ({ value: String(s.id), label: s.terms.name + " #" + s.id }))}
          value={selected ? String(selected.id) : ""}
          onChange={(value) => onChange({ ...values, selectedPackage: Number(value) })}
        />
        {selected && (
          <FloatingDropdown
            label="Package services"
            icon={<Scissors className="size-4" />}
            disabled={disabled}
            containerClassName="min-w-0"
            value={selectedNames.join(", ")}
          >
            {included.map((item) => {
              const { left } = balance(selected, item, values.packageBooking)
              const checked = lines.some((l) => l.service_id === item.id && l.sale === selected.id)
              return (
                <DropdownMenuCheckboxItem
                  key={item.id}
                  checked={checked}
                  closeOnClick={false}
                  disabled={!checked && left <= 0}
                  className="min-h-10 rounded-xl"
                  onCheckedChange={(v) =>
                    onChange(togglePackageService(values, selected.id, String(item.id), v))
                  }
                >
                  <span className="min-w-0 flex-1 break-words">{item.name}</span>
                  <span className="shrink-0 text-xs text-violet-700">
                    {item.qty === null ? "Unlimited" : left + " left"}
                  </span>
                </DropdownMenuCheckboxItem>
              )
            })}
          </FloatingDropdown>
        )}
      </div>
      {selected && (
        <div className="space-y-1 text-xs leading-5 text-slate-600">
          <p>
            {selected.expires
              ? "Valid through " +
                new Date(selected.expires).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "Asia/Kolkata",
                })
              : selected.starts
              ? "Lifetime"
              : "Starts on first visit"}
            . Select services here and adjust quantities below.
          </p>
          {due(selected) > 0 && (
            <p className="font-medium text-amber-700">
              ₹{due(selected).toLocaleString("en-IN")} outstanding on the package, separate from this booking.
            </p>
          )}
        </div>
      )}
    </section>
  )
}

export function PackagePayments({
  booking,
}: {
  booking: Pick<Booking, "customer_id" | "package_lines" | "services" | "status">
}) {
  const { data } = usePackages(booking.customer_id || 0)
  const lines = Object.entries(booking.package_lines ?? {})
  const ids = [...new Set(lines.map(([, line]) => line.sale))]
  return (
    <>
      {ids.map((id) => {
        const sale = data?.sales.find((s) => s.id === id)
        return (
          <div key={id} className="space-y-2 rounded-2xl border border-violet-100 bg-violet-50/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-violet-900">
                <Package className="size-4 shrink-0" />
                <span className="break-words">
                  {sale?.terms.name ?? "Package"} #{id}
                </span>
              </h4>
              <Badge className="bg-emerald-50 text-emerald-800">Covered · ₹0 due</Badge>
            </div>
            {lines
              .filter(([, line]) => line.sale === id)
              .map(([key, line]) => {
                const item = sale?.terms.items.find((i) => i.id === Number(key))
                const name = item?.name ?? booking.services?.find((i) => i.id === Number(key))?.service_name
                return (
                  <div key={key} className="flex flex-wrap justify-between gap-x-2 text-sm">
                    <span className="min-w-0 break-words font-medium text-slate-800">{name}</span>
                    <span className="text-xs leading-5 text-slate-600">
                      {line.qty} {booking.status === "completed" ? "used" : "reserved"}
                      {sale &&
                        item &&
                        " · " + (item.qty === null ? "Unlimited" : balance(sale, item).left + " left")}
                    </span>
                  </div>
                )
              })}
            {sale && due(sale) > 0 && (
              <p className="text-xs text-amber-700">
                Separate package balance · ₹{due(sale).toLocaleString("en-IN")}
              </p>
            )}
          </div>
        )
      })}
    </>
  )
}
