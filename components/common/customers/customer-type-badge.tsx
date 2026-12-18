import { Badge } from "@/components/ui/badge"
import { customerTypeLabels, type CustomerType } from "./customer-types"

export function CustomerTypeBadge({ type, compact = false }: { type: CustomerType; compact?: boolean }) {
  const regular = type === "regular"
  const label = regular ? customerTypeLabels.regular : customerTypeLabels.occasionally
  return (
    <Badge
      variant="secondary"
      title={label}
      className={`${regular ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"} ${compact ? "size-4 p-0 text-[10px]" : ""}`}
    >
      {compact ? label[0] : label}
    </Badge>
  )
}
