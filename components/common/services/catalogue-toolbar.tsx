"use client"
import { Filter, Plus, Search } from "lucide-react"
import { HeaderPortal } from "@/components/common/dashboard/dashboard-header-context"
import { SkeletonCard } from "@/components/common/shared/skeleton-card"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

type ToolbarProps = {
  item: "service" | "package"
  search: string
  setSearch: (value: string) => void
  sortBy: string
  setSortBy: (value: string) => void
  availability?: string
  onAvailability?: (value: string) => void
  onAdd: () => void
  disabled?: boolean
}
export function CatalogueToolbar({
  item,
  search,
  setSearch,
  sortBy,
  setSortBy,
  availability = "all",
  onAvailability,
  onAdd,
  disabled,
}: ToolbarProps) {
  const plural = item + "s"
  const filtered = availability !== "all"
  return (
    <HeaderPortal
      search={
        <div className="relative w-full md:w-48 lg:w-64">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#858aa5]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={`Search ${plural}`}
            placeholder={`Search ${plural}...`}
            className="h-11 rounded-2xl border-slate-100/80 bg-white pl-10 shadow-md shadow-purple-950/5 w-full text-sm"
          />
        </div>
      }
      actions={
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                "inline-flex h-11 w-11 lg:w-32 items-center justify-center gap-2 rounded-2xl border border-slate-100/80 bg-white px-0 md:px-3 text-xs font-semibold shadow-md shadow-purple-950/5 outline-none transition hover:bg-slate-50 shrink-0",
                (sortBy !== "all" || filtered) && "bg-purple-50 text-[#7c3aed] border-purple-200"
              )}
              aria-label="Sort / Filter"
            >
              <Filter className="size-4 text-[#7c3aed]" />
              <span className="hidden lg:inline capitalize">
                {sortBy === "all" ? (filtered ? availability : "Sort / Filter") : sortBy.replace("_", " ")}
              </span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52 rounded-2xl p-1.5">
              <DropdownMenuLabel className="text-xs font-semibold text-slate-500 px-2 py-1">
                Sort {plural}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup value={sortBy} onValueChange={setSortBy}>
                <DropdownMenuRadioItem value="all" className="rounded-xl cursor-pointer">
                  All {plural}
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="price_asc" className="rounded-xl cursor-pointer">
                  Price: Low to High
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="price_desc" className="rounded-xl cursor-pointer">
                  Price: High to Low
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="name_asc" className="rounded-xl cursor-pointer">
                  Name (A-Z)
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
              {onAvailability && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs font-semibold text-slate-500 px-2 py-1">
                    Package availability
                  </DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={availability} onValueChange={onAvailability}>
                    {["all", "active", "inactive"].map((v) => (
                      <DropdownMenuRadioItem
                        key={v}
                        value={v}
                        className="rounded-xl cursor-pointer capitalize"
                      >
                        {v}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            aria-label={`Add ${item}`}
            disabled={disabled}
            className="h-11 w-11 lg:w-40 rounded-2xl bg-[#7c3aed] text-white shadow-md shadow-purple-950/10 hover:bg-[#6d28d9] px-0 md:px-4 shrink-0 flex items-center justify-center"
            onClick={onAdd}
          >
            <Plus className="size-5 lg:size-4" />
            <span className="hidden lg:inline ml-1.5 font-semibold">Add {item}</span>
          </Button>
        </div>
      }
    />
  )
}
export function CatalogueSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
  )
}

export function CatalogueEmpty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="rounded-[1.75rem] border-dashed border-slate-200 bg-white/80 shadow-md shadow-purple-950/5">
      <CardContent className="flex flex-col items-center justify-center p-10 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-[#f3e8ff] text-[#7c3aed]">
          <Plus className="size-5" />
        </div>
        <h3 className="mt-4 text-lg font-semibold">{title}</h3>
        <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">{children}</p>
      </CardContent>
    </Card>
  )
}
