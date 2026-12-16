import { Badge } from "@/components/ui/badge"
import type { CustomerType } from "./customer-types"

export function CustomerTypeBadge({ type, compact = false }: { type: CustomerType; compact?: boolean }) {
  const regular = type === "regular"
  const label = regular ? "Regular" : "Standard"
  return (
    <Badge
      variant="secondary"
      title={label + " customer"}
      className={`${regular ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"} ${compact ? "size-4 p-0 text-[10px]" : ""}`}
    >
      {compact ? label[0] : label}
    </Badge>
  )
}
