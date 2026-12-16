"use client"
import useSWR from "swr"
import { todayInIndia } from "@/server/src/shared/customer-dates"
import { FormDropdown } from "@/components/common/shared/form-dropdown"
import { Package } from "lucide-react"

import { balance, type Plan, type Sale, type ServiceCoverage } from "./package-coverage"
export { balance, due, type Sale, type Plan, type Item } from "./package-coverage"
export const packagesUrl = "/api/services/packages"
export function usePackages(customer?: number) {
  return useSWR<{ templates: Plan[]; sales: Sale[]; customers: { id: number; name: string }[] }>(
    customer === 0 ? null : packagesUrl + (customer ? "?customer=" + customer : "")
  )
}
export function status(s: Sale) {
  const today = todayInIndia()
  if (s.cancelled) return "Cancelled"
  if (s.terms.items.every((i) => balance(s, i).used === i.qty)) return "Completed"
  if (s.expires && s.expires < today) return "Expired"
  if ((s.starts ?? s.purchased) > today) return "Upcoming"
  if (s.expires && Date.parse(s.expires) - Date.parse(today) <= 7 * 86400000) return "Expiring soon"
  return "Active"
}
export function Coverage({
  line,
  change,
  released,
}: {
  line: ServiceCoverage
  change: (value: number) => void
  released: boolean
}) {
  const { choices, sale, quantity, needsChoice } = line
  const match = choices.find((option) => option.id === sale)
  if (!choices.length && !sale) return null
  return (
    <div className="col-span-2 min-w-0 space-y-1.5">
      <FormDropdown
        icon={<Package className="size-4" />}
        label="Payment source"
        options={[
          { value: "0", label: "Regular payment" },
          ...choices.map((option) => ({ value: String(option.id), label: option.label })),
        ]}
        value={needsChoice ? "" : String(sale ?? 0)}
        onChange={(v) => change(Number(v))}
      />
      {needsChoice && (
        <p className="text-xs text-amber-700">Choose which package to use or select regular payment.</p>
      )}
      {match && (
        <p className="text-xs text-purple-700">
          {released
            ? "Cancelled · No visits charged"
            : !match.eligible
            ? "Check the package validity and remaining visits."
            : `Package covers ${quantity} · ₹0 payable` +
              (Number.isFinite(match.left) ? ` · ${match.left - quantity} left after booking` : "")}
        </p>
      )}
      {!sale && !needsChoice && choices.length > 0 && (
        <p className="text-xs text-slate-500">Regular payment · No package visits deducted</p>
      )}
    </div>
  )
}
