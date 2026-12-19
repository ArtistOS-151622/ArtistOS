"use client"

import { useState } from "react"
import { ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type ServiceRow = { id: number | string; name: string; detail?: string }

export function CardServiceList({ services, className }: { services: ServiceRow[]; className?: string }) {
  const [expanded, setExpanded] = useState(false)
  if (!services.length) return null

  return (
    <div className={cn("relative rounded-md border border-slate-200/90 bg-slate-50/40 p-2.5 pt-3.5 shadow-2xs hover:border-slate-300", className)}>
      <span className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        Services ({services.length})
      </span>
      {services.length > 1 && (
        <Button
          type="button"
          variant="ghost"
          aria-expanded={expanded}
          onClick={(event) => {
            event.stopPropagation()
            setExpanded((value) => !value)
          }}
          className="absolute -top-2 right-3 h-4 gap-1 bg-white px-1 text-[10px] font-semibold text-purple-600 hover:bg-white hover:text-purple-800"
        >
          {expanded ? "Show Less" : "Show More"}
          <ChevronDown className={cn("size-3 transition-transform", expanded && "rotate-180")} />
        </Button>
      )}
      <ul className="divide-y divide-slate-100/90">
        {(expanded ? services : services.slice(0, 1)).map(({ id, name, detail }) => (
          <li key={id} className="flex items-center gap-2 py-1.5 first:pt-0 last:pb-0">
            <span className="size-1.5 shrink-0 rounded-full bg-purple-500" />
            <span className="min-w-0 break-words text-xs font-semibold text-slate-800 sm:text-sm">{name}</span>
            {detail && <span className="ml-auto shrink-0 text-[11px] font-bold text-purple-700">{detail}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
