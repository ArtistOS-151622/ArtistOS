"use client"
import { useState } from "react"
import { createPortal } from "react-dom"
import { revalidate } from "@/lib/swr/cache"
import { toast } from "sonner"
import {
  Package,
  History,
  ReceiptText,
  MessageCircle,
  CalendarPlus,
  RotateCw,
  CircleX,
  CheckCheck,
  IndianRupee,
  AlignLeft,
  Clock,
  Hash,
  CreditCard,
  User,
  UserPlus,
  Loader2,
  CalendarDays,
  Plus,
  Scissors,
  Ellipsis,
  Copy,
  Pencil,
  Power,
} from "lucide-react"
import { api, getErrorMessage } from "@/lib/api"
import { useServices } from "@/lib/hooks/use-lookups"
import { todayInIndia } from "@/server/src/shared/customer-dates"
import { Button } from "@/components/ui/button"
import { FloatingInput, FloatingTextarea } from "@/components/common/shared/floating-input"
import { FloatingDropdown } from "@/components/common/shared/floating-dropdown"
import { FormDropdown } from "@/components/common/shared/form-dropdown"
import { DatePicker } from "@/components/common/shared/date-picker"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent } from "@/components/ui/card"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuContent,
} from "@/components/ui/dropdown-menu"
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion"
import { SkeletonCard } from "@/components/common/shared/skeleton-card"
import { AppModal } from "@/components/common/shared/app-modal"
import { CustomerForm } from "../customers/customer-form"
import { customerPayload, emptyCustomerForm, type Customer } from "../customers/customer-types"
import { CatalogueEmpty, CatalogueSkeleton, CatalogueToolbar } from "./catalogue-toolbar"
import { ServiceManager } from "./service-manager"
import { packageHistory } from "./package-coverage"
import { usePackages, packagesUrl, type Sale, type Plan, status, due, balance } from "./package-data"

const blank: Plan = {
  name: "",
  description: "",
  duration: 6,
  unit: "months",
  price: 0,
  items: [],
  active: true,
}
const options = (values: string[]) =>
  values.map((value) => ({ value, label: value.charAt(0).toUpperCase() + value.slice(1) }))
const money = (v: number) => "₹" + v.toLocaleString("en-IN", { maximumFractionDigits: 2 })
const term = (p: Plan) =>
  p.unit === "lifetime" ? "Lifetime" : p.duration + " " + (p.duration === 1 ? p.unit.slice(0, -1) : p.unit)
function savings(p: Plan) {
  if (p.items.some((i) => i.qty === null)) return "Includes unlimited visits"
  const value = p.items.reduce((n, i) => n + i.price * (i.qty ?? 0), 0)
  return (
    "Regular " +
    money(value) +
    (value > p.price
      ? " · Save " + money(value - p.price) + " (" + Math.round((100 * (value - p.price)) / value) + "%)"
      : "")
  )
}
function expiry(day: string, p: Plan) {
  if (!day || p.unit === "lifetime") return ""
  const d = new Date(day)
  if (p.unit === "months" || p.unit === "years") {
    const date = d.getUTCDate()
    d.setUTCMonth(d.getUTCMonth() + p.duration * (p.unit === "years" ? 12 : 1), 1)
    const last = new Date(d)
    last.setUTCMonth(last.getUTCMonth() + 1, 0)
    d.setUTCDate(Math.min(date, last.getUTCDate()))
  } else d.setUTCDate(d.getUTCDate() + p.duration * (p.unit === "weeks" ? 7 : 1))
  return d.toISOString().slice(0, 10)
}

export function ServiceTabs() {
  const [tab, setTab] = useState("services")
  return (
    <Tabs value={tab} onValueChange={(value) => setTab(String(value))} className="gap-5">
      <TabsList className="w-full rounded-2xl border border-white/80 bg-white/80 p-1 shadow-sm shadow-purple-950/5 sm:w-fit group-data-horizontal/tabs:h-12">
        {(
          [
            ["services", "Services", Scissors],
            ["packages", "Packages", Package],
          ] as const
        ).map(([value, label, Icon]) => (
          <TabsTrigger
            key={value}
            value={value}
            className="rounded-xl px-5 font-semibold text-slate-500 data-active:bg-violet-600 data-active:text-white"
          >
            <Icon />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      {/* Only the selected panel owns the dashboard header. Keep both lists and their filters alive. */}
      <TabsContent
        value="services"
        keepMounted
        className={
          tab === "services"
            ? "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
            : "hidden"
        }
      >
        <ServiceManager showToolbar={tab === "services"} />
      </TabsContent>
      <TabsContent
        value="packages"
        keepMounted
        className={
          tab === "packages"
            ? "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150"
            : "hidden"
        }
      >
        <Packages showToolbar={tab === "packages"} />
      </TabsContent>
    </Tabs>
  )
}
export function CustomerPackages({ customer }: { customer: Customer }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" size="sm" className="relative mt-3" onClick={() => setOpen(true)}>
        <Package /> Packages
      </Button>
      {open && createPortal(<Packages customer={customer} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}
type Action = "save" | "sell" | "pay" | "redeem" | "extend" | "cancel" | "toggle"
const titles = {
  save: "Save package",
  sell: "Sell package",
  pay: "Record payment",
  redeem: "Quick redeem",
  extend: "Extend validity",
  cancel: "Cancel purchase",
  toggle: "Change availability",
}
function Packages({
  customer,
  onClose,
  showToolbar = false,
}: {
  customer?: Customer
  onClose?: () => void
  showToolbar?: boolean
}) {
  const { data, error } = usePackages(customer?.id)
  const [action, setAction] = useState<Action>()
  const { services } = useServices({ enabled: action === "save" })
  const [plan, setPlan] = useState(blank)
  const [sale, setSale] = useState<Sale>()
  const [client, setClient] = useState("")
  const [mode, setMode] = useState("Purchase date")
  const [date, setDate] = useState(todayInIndia())
  const [start, setStart] = useState(todayInIndia())
  const [method, setMethod] = useState("Cash")
  const [service, setService] = useState("")
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [newClient, setNewClient] = useState(emptyCustomerForm)
  const [search, setSearch] = useState("")
  const [sortBy, setSortBy] = useState("all")
  const [availability, setAvailability] = useState("all")
  function open(a: Action, p = blank, s?: Sale) {
    setAction(a)
    setPlan(p)
    setSale(s)
    setClient(String(customer?.id ?? s?.customer_id ?? ""))
    setMode("Purchase date")
    setDate(a === "extend" ? "" : todayInIndia())
    setStart(todayInIndia())
    setMethod("Cash")
    setService("")
    setAdding(false)
  }
  const toolbar = showToolbar && (
    <CatalogueToolbar
      item="package"
      search={search}
      setSearch={setSearch}
      sortBy={sortBy}
      setSortBy={setSortBy}
      availability={availability}
      onAvailability={setAvailability}
      onAdd={() => open("save")}
      disabled={!data}
    />
  )
  const active = data?.templates.filter((t) => t.active) ?? []
  function sheet(content: React.ReactNode) {
    if (!customer || !onClose) return content
    return (
      <AppModal
        open
        title="Customer packages"
        description={customer.customer_name}
        icon={<Package className="size-5" />}
        onClose={onClose}
        footer={
          data &&
          !error &&
          (active.length ? (
            <Button
              className="h-11 w-full rounded-2xl bg-[#7c3aed] font-semibold text-white shadow-md shadow-purple-950/10 hover:bg-[#6d28d9] sm:w-auto sm:px-5"
              onClick={() => open("sell", active[0])}
            >
              <Plus className="size-4" />
              Sell package
            </Button>
          ) : (
            <span className="text-sm text-slate-500">
              Create or activate a package in Services to sell it here.
            </span>
          ))
        }
      >
        {content}
      </AppModal>
    )
  }
  if (error)
    return sheet(
      <>
        {toolbar}
        <p>Unable to load packages. {getErrorMessage(error, "Please retry.")}</p>
      </>
    )
  if (!data)
    return sheet(
      customer ? (
        <SkeletonCard />
      ) : (
        <>
          {toolbar}
          <CatalogueSkeleton />
        </>
      )
    )
  const { customers } = data
  const query = search.trim().toLowerCase()
  const matches = (p: Plan) =>
    [p.name, p.description, ...p.items.map((i) => i.name)].some((text) => text?.toLowerCase().includes(query))
  const available = data.templates.filter(
    (p) => availability === "all" || p.active === (availability === "active")
  )
  const ids = new Set(available.map((p) => p.id))
  function compare(a: Plan, b: Plan) {
    if (sortBy === "price_asc") return a.price - b.price
    if (sortBy === "price_desc") return b.price - a.price
    if (sortBy === "name_asc") return a.name.localeCompare(b.name)
    return 0
  }
  const templates = available.filter(matches).sort(compare)
  const sales = data.sales
    .filter(
      (s) =>
        (availability === "all" || ids.has(s.template_id)) &&
        (matches(s.terms) || s.customer.toLowerCase().includes(query) || s.phone?.includes(query))
    )
    .sort((a, b) => compare({ ...a.terms, price: a.price }, { ...b.terms, price: b.price }))
  async function run(payload: object) {
    setBusy(true)
    try {
      await api.post(packagesUrl, payload)
      setAction(undefined)
      toast.success("Packages updated")
      await revalidate((k) => typeof k === "string" && k.startsWith(packagesUrl))
    } catch (e) {
      toast.error(getErrorMessage(e, "Could not update package"))
    } finally {
      setBusy(false)
    }
  }
  async function addCustomer() {
    setBusy(true)
    try {
      const result = await api.post<{ customer: Customer }>("/api/customers", customerPayload(newClient))
      setClient(String(result.data.customer.id))
      setNewClient(emptyCustomerForm)
      setAdding(false)
      await revalidate(packagesUrl)
    } catch (e) {
      toast.error(getErrorMessage(e, "Could not create customer"))
    } finally {
      setBusy(false)
    }
  }
  const renew = (s: Sale) => active.find((p) => p.id === s.template_id)
  const end = expiry(mode === "Custom" ? start : date, plan)
  const empty = !data.templates.length && !customer
  const close = () => {
    if (!busy) {
      if (adding) setAdding(false)
      else setAction(undefined)
    }
  }
  const submitLabel = adding
    ? "Add customer"
    : action === "save"
    ? plan.id
      ? "Update package"
      : "Create package"
    : action
    ? titles[action]
    : ""
  return sheet(
    <div className="space-y-5 text-sm">
      {toolbar}
      {empty ? (
        <CatalogueEmpty title="No packages added yet">
          Bundle services at one price, set a validity period and track each customer’s remaining visits.
        </CatalogueEmpty>
      ) : !customer && !templates.length && !sales.length ? (
        <Card className="rounded-[1.75rem] bg-white/80 shadow-md shadow-purple-950/5">
          <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
            <h3 className="text-lg font-semibold">No matching packages or purchases</h3>
            <Button
              variant="outline"
              onClick={() => {
                setSearch("")
                setAvailability("all")
                setSortBy("all")
              }}
            >
              Clear search and filters
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {!customer && templates.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {templates.map((p) => (
            <Card
              key={p.id}
              className="min-w-0 rounded-xl border border-slate-100/80 bg-white py-0 shadow-md shadow-purple-950/5"
            >
              <CardContent className="flex h-full flex-col p-3">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-violet-50 text-violet-600">
                    <Package className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words text-base font-semibold text-slate-900">{p.name}</h3>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                      <CalendarDays className="size-3.5" />
                      {term(p)}
                    </span>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={"Manage " + p.name}
                      className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
                    >
                      <Ellipsis className="size-5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => open("save", p)}>
                        <Pencil />
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => open("save", { ...p, id: undefined, name: p.name + " copy" })}
                      >
                        <Copy />
                        Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={busy} onClick={() => run({ action: "toggle", id: p.id })}>
                        <Power />
                        {p.active ? "Deactivate" : "Activate"}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {p.description && (
                  <p className="mt-3 break-words text-sm leading-5 text-slate-500">{p.description}</p>
                )}
                <div className="my-4 rounded-2xl bg-slate-50 px-4 py-2">
                  {p.items.map((i) => (
                    <div key={i.id} className="flex justify-between gap-3 py-1.5 text-slate-700">
                      <span className="min-w-0 break-words">{i.name}</span>
                      <span className="shrink-0 font-semibold text-violet-700">
                        {i.qty === null ? "Unlimited" : "× " + i.qty}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                  <strong className="text-xl tracking-tight text-slate-900">{money(p.price)}</strong>
                  <Badge
                    className={p.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}
                  >
                    {p.active ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <p className="mb-4 mt-1 text-xs text-slate-500">{savings(p)}</p>
                <Button
                  className="h-10 w-full rounded-xl"
                  disabled={!p.active}
                  onClick={() => open("sell", p)}
                >
                  Sell package
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      {customer ? (
        sales.length ? (
          <div className="space-y-4">
            {sales.map((s) => (
              <PurchaseCard key={s.id} sale={s} renewal={renew(s)} open={open} />
            ))}
          </div>
        ) : (
          <p className="rounded-2xl bg-slate-50 p-6 text-center text-slate-500">No packages purchased yet.</p>
        )
      ) : (
        sales.length > 0 && (
          <Card className="gap-0 overflow-hidden rounded-2xl border-slate-100 bg-white py-0 shadow-md shadow-purple-950/5">
            <h2 className="flex items-center gap-2 border-b border-slate-100 px-4 py-4 text-base font-semibold tracking-tight text-slate-900 sm:px-5">
              <ReceiptText className="size-5 text-violet-600" />
              Customer purchases
              <Badge className="bg-violet-50 text-violet-700">{sales.length}</Badge>
            </h2>
            <div
              className={
                purchaseColumns +
                " hidden bg-slate-50 px-5 py-3 pr-12 text-xs font-semibold text-slate-500 lg:grid"
              }
            >
              <span>Customer</span>
              <span>Package</span>
              <span>Validity</span>
              <span>Status</span>
              <span className="text-right">Payment</span>
            </div>
            <Accordion>
              {sales.map((s) => (
                <PurchaseCard key={s.id} sale={s} showCustomer renewal={renew(s)} open={open} />
              ))}
            </Accordion>
          </Card>
        )
      )}
      {action &&
        createPortal(
          <AppModal
            open
            title={adding ? "Add customer" : action === "save" && plan.id ? "Edit package" : submitLabel}
            icon={adding ? <UserPlus className="size-5" /> : <Package className="size-5" />}
            description={
              adding
                ? undefined
                : action === "save"
                ? "Choose services, visit limits, validity and pricing."
                : action === "sell"
                ? "Choose a customer and set the package dates and payment."
                : sale?.customer + " · " + plan.name
            }
            onClose={close}
            footer={
              <>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  className="h-11 rounded-2xl border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  onClick={close}
                >
                  {adding ? "Back" : "Cancel"}
                </Button>
                <Button
                  form={adding ? "package-customer" : "package-form"}
                  type="submit"
                  className="h-11 min-w-0 rounded-2xl bg-[#7c3aed] text-white shadow-md shadow-purple-950/10 hover:bg-[#6d28d9]"
                  disabled={busy || (!adding && action === "save" && !plan.items.length)}
                >
                  {busy && <Loader2 className="size-4 animate-spin" />}
                  {busy ? "Saving…" : submitLabel}
                </Button>
              </>
            }
          >
            {adding ? (
              <CustomerForm
                values={newClient}
                onChange={setNewClient}
                onSubmit={addCustomer}
                loading={busy}
                formId="package-customer"
              />
            ) : (
              <form
                id="package-form"
                className="grid min-w-0 grid-cols-1 gap-4 text-sm md:grid-cols-2 [&>*]:min-w-0"
                onSubmit={(e) => {
                  e.preventDefault()
                  const fields = Object.fromEntries(new FormData(e.currentTarget))
                  if ((action === "sell" && !client) || (action === "redeem" && !service))
                    return toast.error("Select a customer or service")
                  if (action === "sell" && (!date || (mode === "Custom" && (!start || start < date))))
                    return toast.error("Choose a start date on or after purchase.")
                  if (action === "extend" && (!date || (sale?.expires && date <= sale.expires)))
                    return toast.error("Choose a later expiry date.")
                  void run(
                    action === "save"
                      ? { ...plan, action }
                      : {
                          action,
                          id: action === "sell" ? plan.id : sale?.id,
                          method,
                          date,
                          start,
                          mode,
                          ...(action === "sell" ? { customer: client } : {}),
                          ...(service ? { service } : {}),
                          ...fields,
                        }
                  )
                }}
              >
                {action === "save" && (
                  <>
                    <FloatingInput
                      label="Package name"
                      icon={<Package className="size-4" />}
                      required
                      maxLength={120}
                      value={plan.name}
                      onChange={(e) => setPlan({ ...plan, name: e.target.value })}
                    />
                    <FloatingInput
                      label="Package price"
                      icon={<IndianRupee className="size-4" />}
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step=".01"
                      required
                      value={plan.price || ""}
                      onChange={(e) => setPlan({ ...plan, price: Number(e.target.value) })}
                    />
                    <FloatingTextarea
                      containerClassName="md:col-span-2"
                      label="Description"
                      icon={<AlignLeft className="size-4" />}
                      rows={2}
                      value={plan.description}
                      onChange={(e) => setPlan({ ...plan, description: e.target.value })}
                    />
                    <div className="grid grid-cols-[2fr_3fr] gap-2 sm:grid-cols-2 sm:gap-4 md:col-span-2">
                      {plan.unit !== "lifetime" && (
                        <FloatingInput
                          label="Validity"
                          icon={<Clock className="size-4" />}
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={1000}
                          required
                          value={plan.duration || ""}
                          onChange={(e) => setPlan({ ...plan, duration: Number(e.target.value) })}
                        />
                      )}
                      <FormDropdown
                        containerClassName={plan.unit === "lifetime" ? "col-span-2" : "min-w-0"}
                        className="max-sm:pr-2"
                        label="Validity unit"
                        icon={<CalendarDays className="size-4" />}
                        value={plan.unit}
                        options={options(["days", "weeks", "months", "years", "lifetime"])}
                        onChange={(unit) => setPlan({ ...plan, unit, duration: plan.duration || 1 })}
                      />
                    </div>
                    <FloatingDropdown
                      containerClassName="md:col-span-2"
                      contentClassName="max-h-64 overflow-y-auto"
                      icon={<Scissors className="size-4" />}
                      label="Included services"
                      value={plan.items.map((i) => i.name).join(", ")}
                    >
                      {!services.length && (
                        <p className="p-3 text-sm text-slate-500">Add a service in the Services tab first.</p>
                      )}
                      {services.map((s) => (
                        <DropdownMenuCheckboxItem
                          key={s.id}
                          closeOnClick={false}
                          checked={plan.items.some((i) => i.id === s.id)}
                          onCheckedChange={(checked) =>
                            setPlan((prev) => ({
                              ...prev,
                              items: checked
                                ? [
                                    ...prev.items,
                                    { id: s.id, name: s.service_name, price: Number(s.price), qty: 1 },
                                  ]
                                : prev.items.filter((i) => i.id !== s.id),
                            }))
                          }
                        >
                          <span className="min-w-0 flex-1 truncate">{s.service_name}</span>
                          <span className="shrink-0 text-xs text-slate-500">{money(Number(s.price))}</span>
                        </DropdownMenuCheckboxItem>
                      ))}
                    </FloatingDropdown>
                    {plan.items.length > 0 && (
                      <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 md:col-span-2">
                        {plan.items.map((i) => {
                          function update(qty: number | null) {
                            setPlan((prev) => ({
                              ...prev,
                              items: prev.items.map((j) => (i.id === j.id ? { ...j, qty } : j)),
                            }))
                          }
                          return (
                            <div
                              key={i.id}
                              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-4 sm:grid-cols-[minmax(0,1fr)_7rem_auto] sm:px-4"
                            >
                              <div className="col-span-2 min-w-0 sm:col-span-1">
                                <p className="break-words font-semibold text-slate-800">{i.name}</p>
                                <span className="text-xs text-slate-500">{money(i.price)} per visit</span>
                              </div>
                              <FloatingInput
                                label="Visits"
                                aria-label={i.name + " visits"}
                                icon={<Hash className="size-4" />}
                                type="number"
                                inputMode="numeric"
                                disabled={i.qty === null}
                                required
                                min={1}
                                value={i.qty || ""}
                                onChange={(e) => update(Number(e.target.value))}
                              />
                              <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                                <Switch
                                  checked={i.qty === null}
                                  onCheckedChange={(v) => update(v ? null : 1)}
                                  aria-label={"Unlimited " + i.name}
                                />
                                Unlimited
                              </label>
                            </div>
                          )
                        })}
                        <div className="flex flex-wrap items-center justify-between gap-2 bg-violet-50 px-4 py-3 text-violet-800">
                          <span className="text-xs">{savings(plan)}</span>
                          <strong>{money(plan.price)}</strong>
                        </div>
                      </div>
                    )}
                  </>
                )}
                {action === "sell" && (
                  <>
                    <FormDropdown
                      containerClassName="md:col-span-2"
                      label="Package"
                      icon={<Package className="size-4" />}
                      value={String(plan.id)}
                      options={active.map((p) => ({ value: String(p.id), label: p.name + " · " + term(p) }))}
                      onChange={(v) => setPlan(active.find((p) => p.id === Number(v))!)}
                    />
                    {customer ? (
                      <FloatingInput
                        containerClassName="md:col-span-2"
                        label="Customer"
                        icon={<User className="size-4" />}
                        value={customer.customer_name}
                        readOnly
                      />
                    ) : (
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 md:col-span-2">
                        <FormDropdown
                          containerClassName="min-w-0"
                          label="Customer"
                          icon={<User className="size-4" />}
                          value={client}
                          onChange={setClient}
                          options={customers.map((c) => ({ value: String(c.id), label: c.name }))}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          aria-label="Add customer"
                          className="h-[46px] rounded-lg border-violet-200 text-violet-700"
                          onClick={() => setAdding(true)}
                        >
                          <UserPlus className="size-4" />
                          <span className="hidden sm:inline">Add customer</span>
                        </Button>
                      </div>
                    )}
                    <DatePicker
                      label="Purchase date"
                      value={date}
                      maxDate={todayInIndia()}
                      onChange={setDate}
                    />
                    <FormDropdown
                      label="Validity starts"
                      icon={<Clock className="size-4" />}
                      value={mode}
                      onChange={setMode}
                      options={options(["Purchase date", "First use", "Custom"])}
                    />
                    {mode === "Custom" && <DatePicker label="Start date" value={start} onChange={setStart} />}
                    <FloatingInput
                      containerClassName={mode === "Custom" ? "" : "md:col-span-2"}
                      label="Selling price"
                      icon={<IndianRupee className="size-4" />}
                      key={plan.id}
                      name="price"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step=".01"
                      required
                      defaultValue={plan.price}
                    />
                    <p className="rounded-xl bg-violet-50 px-4 py-3 text-sm font-medium text-violet-700 md:col-span-2">
                      {mode === "First use"
                        ? term(plan) + " from first visit"
                        : end
                        ? "Valid through " + end
                        : "Lifetime"}
                    </p>
                  </>
                )}
                {(action === "pay" || action === "sell") && (
                  <>
                    <FloatingInput
                      label="Amount received"
                      icon={<IndianRupee className="size-4" />}
                      name="amount"
                      required
                      type="number"
                      inputMode="decimal"
                      min={action === "pay" ? 0.01 : 0}
                      max={action === "pay" && sale ? due(sale) : undefined}
                      step=".01"
                      defaultValue={action === "pay" && sale ? due(sale) : 0}
                    />
                    <FormDropdown
                      label="Payment method"
                      icon={<CreditCard className="size-4" />}
                      value={method}
                      onChange={setMethod}
                      options={options(["Cash", "UPI", "Check", "Bank Transfer"])}
                    />
                  </>
                )}
                {action === "sell" && (
                  <FloatingTextarea
                    containerClassName="md:col-span-2"
                    icon={<AlignLeft className="size-4" />}
                    rows={2}
                    name="notes"
                    label="Notes"
                  />
                )}
                {action === "redeem" && sale && (
                  <>
                    {due(sale) > 0 && (
                      <p className="rounded-xl bg-amber-50 p-3 text-amber-800 md:col-span-2">
                        {money(due(sale))} outstanding
                      </p>
                    )}
                    <FormDropdown
                      label="Service"
                      icon={<Scissors className="size-4" />}
                      options={plan.items
                        .filter((i) => balance(sale, i).left > 0)
                        .map((i) => ({
                          value: String(i.id),
                          label:
                            i.name + " · " + (i.qty === null ? "Unlimited" : balance(sale, i).left + " left"),
                        }))}
                      value={service}
                      onChange={setService}
                    />
                    <FloatingInput
                      label="Visits"
                      icon={<Hash className="size-4" />}
                      type="number"
                      inputMode="numeric"
                      name="qty"
                      required
                      min={1}
                      defaultValue="1"
                    />
                  </>
                )}
                {action === "extend" && (
                  <>
                    <FloatingInput
                      label="Current expiry"
                      icon={<CalendarDays className="size-4" />}
                      readOnly
                      value={sale?.expires ?? ""}
                    />
                    <DatePicker label="New expiry" value={date} onChange={setDate} />
                  </>
                )}
                {action === "cancel" && (
                  <p className="leading-6 md:col-span-2">
                    Cancel {plan.name} for {sale?.customer}? This stops further use. Payments are retained and
                    no refund is issued.
                  </p>
                )}
              </form>
            )}
          </AppModal>,
          document.body
        )}
    </div>
  )
}

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
})
const timeFormat = new Intl.DateTimeFormat("en-IN", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
})
const day = (value: string) => dayFormat.format(new Date(value))

function PurchaseHistory({ sale }: { sale: Sale }) {
  return (
    <Accordion className="border-t border-slate-100">
      <AccordionItem value="history">
        <AccordionTrigger className="items-center gap-2 py-3 text-sm font-semibold text-slate-700">
          <History className="size-4 shrink-0 text-violet-600" />
          Usage &amp; payment history
        </AccordionTrigger>
        <AccordionContent>
          <ol className="divide-y divide-slate-100">
            {packageHistory(sale).map((e) => {
              const service = sale.terms.items.find((i) => i.id === e.service_id)
              const Icon = e.amount
                ? CreditCard
                : service
                ? Scissors
                : e.kind === "Extended"
                ? CalendarPlus
                : Package
              return (
                <li key={e.id} className="flex items-start gap-2.5 py-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-violet-50 text-violet-600">
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm font-semibold text-slate-900">
                      <span className="min-w-0 break-words">
                        {e.amount
                          ? "Payment received"
                          : service
                          ? service.name
                          : e.kind === "Purchased"
                          ? "Package purchased"
                          : e.kind}
                      </span>
                      {e.amount > 0 ? (
                        <span className="text-emerald-700">{money(e.amount)}</span>
                      ) : (
                        service && (
                          <span className="text-xs font-medium text-violet-700">
                            {e.kind} × {Math.abs(e.quantity)}
                          </span>
                        )
                      )}
                    </div>
                    {(e.method || e.booking_id || e.visit) && (
                      <div className="text-xs text-slate-600">
                        {[
                          e.method,
                          e.booking_id && "Booking #" + e.booking_id,
                          e.visit && (e.kind === "Extended" ? "Valid until " : "Visit ") + day(e.visit),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    )}
                    <time className="block text-xs text-slate-500" dateTime={e.happened}>
                      {day(e.happened)} · {timeFormat.format(new Date(e.happened))}
                    </time>
                  </div>
                </li>
              )
            })}
          </ol>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}

const purchaseColumns = "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_minmax(0,1fr)_7rem_8rem] lg:gap-4"

function PurchaseCard({
  sale: s,
  showCustomer,
  renewal,
  open,
}: {
  sale: Sale
  showCustomer?: boolean
  renewal?: Plan
  open: (action: Action, plan: Plan, sale: Sale) => void
}) {
  const [downloading, setDownloading] = useState(false)
  async function downloadReceipt() {
    setDownloading(true)
    try {
      const [{ packageReceipt }, { data }] = await Promise.all([
        import("@/components/pdf/package-receipt"),
        api.get("/api/profile"),
      ])
      const validity = s.starts
        ? day(s.starts) + " to " + (s.expires ? day(s.expires) : "lifetime")
        : term(s.terms) + " from first use"
      const blob = await packageReceipt(s, data.profile, state, validity, day)
      const link = document.createElement("a")
      link.href = URL.createObjectURL(blob)
      link.download = "Package-Receipt-" + s.id + ".pdf"
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 60000)
    } catch {
      toast.error("Unable to download package receipt. Please try again.")
    } finally {
      setDownloading(false)
    }
  }
  const state = status(s)
  const unpaid = due(s)
  const visits = s.terms.items.map((i) => ({ ...i, ...balance(s, i) }))
  const canRedeem = ["Active", "Expiring soon"].includes(state) && visits.some((i) => i.left > 0)
  const message = [
    "Hi " + s.customer + ", here is your " + s.terms.name + " package update.",
    s.expires ? "Valid through " + day(s.expires) : term(s.terms),
    ...visits.map((i) => i.name + " · " + (i.qty === null ? "Unlimited" : i.left + " available")),
    unpaid > 0 ? "Outstanding " + money(unpaid) : "Fully paid",
  ].join("\n")
  const badge = (
    <Badge
      className={
        state === "Active"
          ? "bg-emerald-50 text-emerald-700"
          : state === "Expiring soon"
          ? "bg-amber-50 text-amber-800"
          : "bg-slate-100 text-slate-600"
      }
    >
      {state}
    </Badge>
  )
  const services = (
    <div className="min-w-0">
      {s.notes && <p className="mb-3 break-words text-sm text-slate-600">{s.notes}</p>}
      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Included services</h4>
      <ul className="divide-y divide-slate-100">
        {visits.map((i) => (
          <li className="flex items-center justify-between gap-2 py-2.5" key={i.id}>
            <div className="min-w-0">
              <div className="break-words font-semibold text-slate-800">{i.name}</div>
              {(i.used > 0 || i.reserved > 0) && (
                <div className="mt-0.5 text-xs text-slate-500">
                  {i.used} used{i.reserved > 0 && " · " + i.reserved + " reserved"}
                </div>
              )}
            </div>
            <Badge className={i.left > 0 ? "bg-violet-50 text-violet-700" : "bg-slate-100 text-slate-500"}>
              {i.qty === null ? "Unlimited" : i.left + " of " + i.qty + " left"}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  )
  const actions = (
    <div className="min-w-0">
      <div className="mb-4 mt-2 flex gap-2 print:hidden">
        {canRedeem && (
          <Button
            className="h-11 min-w-0 flex-1 rounded-xl bg-[#7c3aed] font-semibold hover:bg-[#6d28d9]"
            onClick={() => open("redeem", s.terms, s)}
          >
            Quick redeem
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger
            className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            aria-label={"More actions for " + s.terms.name}
          >
            {downloading ? <Loader2 className="size-4 animate-spin" /> : <Ellipsis className="size-4" />}
            {downloading ? "Preparing PDF" : "More"}
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-56 rounded-2xl p-1.5 [&_[role=menuitem]]:min-h-10 [&_[role=menuitem]]:gap-2 [&_[role=menuitem]]:rounded-xl [&_[role=menuitem]]:px-3"
          >
            {!s.cancelled && unpaid > 0 && (
              <DropdownMenuItem onClick={() => open("pay", s.terms, s)}>
                <CreditCard />
                Record payment
              </DropdownMenuItem>
            )}
            {!s.cancelled && s.expires && (
              <DropdownMenuItem onClick={() => open("extend", s.terms, s)}>
                <CalendarPlus />
                Extend validity
              </DropdownMenuItem>
            )}
            {renewal && (
              <DropdownMenuItem onClick={() => open("sell", renewal, s)}>
                <RotateCw />
                Renew package
              </DropdownMenuItem>
            )}
            <DropdownMenuItem disabled={downloading} onClick={downloadReceipt}>
              <ReceiptText />
              Download receipt
            </DropdownMenuItem>
            {!s.cancelled && s.phone && (
              <DropdownMenuItem
                render={
                  <a
                    href={
                      "https://wa.me/" + s.phone.replace(/\D/g, "") + "?text=" + encodeURIComponent(message)
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                <MessageCircle />
                WhatsApp {state === "Expiring soon" ? "expiry reminder" : "update"}
              </DropdownMenuItem>
            )}
            {!s.cancelled && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => open("cancel", s.terms, s)}>
                  <CircleX />
                  Cancel package
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <PurchaseHistory sale={s} />
    </div>
  )
  if (showCustomer) {
    const initials = s.customer
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .join("")
      .slice(0, 2)
      .toUpperCase()
    const validity = !s.starts
      ? term(s.terms) + " from first visit"
      : s.expires
      ? "Until " + day(s.expires)
      : "Lifetime"
    return (
      <AccordionItem value={String(s.id)} className="min-w-0 border-slate-100">
        <AccordionTrigger className="min-w-0 items-center gap-2 rounded-none px-3 py-4 hover:bg-violet-50/50 hover:no-underline aria-expanded:bg-violet-50/60 sm:px-5">
          <span
            className={
              purchaseColumns +
              " grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-3"
            }
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Avatar size="lg" className="rounded-xl">
                <AvatarFallback className="rounded-xl bg-violet-100 font-bold text-violet-700">
                  {initials || "CU"}
                </AvatarFallback>
              </Avatar>
              <span className="min-w-0">
                <span className="block break-words font-semibold text-slate-900">{s.customer}</span>
                <span className="block break-words text-xs text-slate-500">{s.phone}</span>
              </span>
            </span>
            <span className="min-w-0">
              <span className="block break-words font-semibold text-slate-800">{s.terms.name}</span>
              <span className="text-xs text-slate-500">
                #{s.id} · {day(s.purchased)}
              </span>
            </span>
            <span className="col-span-2 -mt-2 text-xs text-slate-500 lg:col-span-1 lg:mt-0 lg:text-sm lg:text-slate-700">
              {validity}
              {s.starts && (
                <span className="hidden text-xs text-slate-500 lg:block">From {day(s.starts)}</span>
              )}
            </span>
            <span className="col-start-2 row-start-1 justify-self-end lg:col-auto lg:row-auto lg:justify-self-start">
              {badge}
            </span>
            <span className="col-start-2 row-start-2 max-w-28 break-words text-right lg:col-auto lg:row-auto lg:max-w-none">
              <span className="block font-bold text-slate-900">{money(s.price)}</span>
              <span className={unpaid > 0 ? "text-xs text-amber-700" : "text-xs text-emerald-700"}>
                {unpaid > 0 ? money(unpaid) + " due" : "Fully paid"}
              </span>
            </span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="grid gap-3 px-4 pt-4 sm:px-5 lg:grid-cols-2 lg:gap-10">
          <div>
            {s.starts && <p className="mb-3 text-xs text-slate-500 lg:hidden">Valid from {day(s.starts)}</p>}
            {services}
          </div>
          {actions}
        </AccordionContent>
      </AccordionItem>
    )
  }
  return (
    <Card className="min-w-0 rounded-2xl border border-slate-200/80 bg-white py-0 shadow-sm shadow-purple-950/5">
      <CardContent className="min-w-0 px-3.5 pt-4 text-sm sm:px-5 sm:pt-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="break-words text-lg font-bold leading-6 tracking-tight text-slate-900">
              {s.terms.name}
            </h3>
            <div className="mt-1 text-xs text-slate-500">
              #{s.id} · Purchased {day(s.purchased)}
            </div>
          </div>
          {badge}
        </div>
        <div className="my-4 space-y-2 rounded-xl bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-lg tracking-tight text-slate-900">{money(s.price)}</strong>
            {unpaid > 0 ? (
              <span className="text-xs font-semibold text-amber-700">{money(unpaid)} due</span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCheck className="size-4" />
                Fully paid
              </span>
            )}
          </div>
          <div className="flex items-start gap-2 text-xs font-medium leading-5 text-slate-600">
            <CalendarDays className="mt-0.5 size-4 shrink-0 text-violet-600" />
            <span>
              {!s.starts ? (
                term(s.terms) + " from first visit"
              ) : s.expires ? (
                <>
                  <span className="whitespace-nowrap">{day(s.starts)}</span> –{" "}
                  <span className="whitespace-nowrap">{day(s.expires)}</span>
                </>
              ) : (
                "Lifetime from " + day(s.starts)
              )}
            </span>
          </div>
        </div>
        {services}
        {actions}
      </CardContent>
    </Card>
  )
}

export function PackageReport({ range }: { range: { start: string; end: string } | null }) {
  const { data, error } = usePackages()
  if (!data) return error ? <p>Unable to load packages</p> : <CatalogueSkeleton />
  const within = (d: string) => !range || (d >= range.start && d <= range.end)
  const sales = data.sales.filter((s) => within(s.purchased))
  const revenue = data.sales
    .flatMap((s) => s.events)
    .filter((e) => within(todayInIndia(new Date(e.happened))))
    .reduce((n, e) => n + e.amount, 0)
  const metrics = {
    "Packages sold": sales.length,
    "Payments received": money(revenue),
    "Outstanding on sales": money(sales.filter((s) => !s.cancelled).reduce((n, s) => n + due(s), 0)),
    Active: sales.filter((s) => ["Active", "Expiring soon"].includes(status(s))).length,
    "Expiring soon": sales.filter((s) => status(s) === "Expiring soon").length,
  }
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {Object.entries(metrics).map(([label, value]) => (
          <Card key={label}>
            <CardContent>
              {label}
              <p className="text-xl font-semibold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-sm">
        Payments use collection dates. Balances reflect current usage for purchases in this period.
      </p>
      {data.templates
        .map((t) => ({ t, rows: sales.filter((s) => s.template_id === t.id) }))
        .sort((a, b) => b.rows.length - a.rows.length)
        .map(({ t, rows }) => {
          const items = rows.flatMap((s) => s.terms.items.map((i) => balance(s, i)))
          return (
            <Card key={t.id}>
              <CardContent>
                <strong>
                  {t.name} · {rows.length} sold
                </strong>
                <p>
                  {items.reduce((n, i) => n + i.used, 0)} used · {items.reduce((n, i) => n + i.reserved, 0)}{" "}
                  reserved · {items.reduce((n, i) => n + (Number.isFinite(i.left) ? i.left : 0), 0)} unused
                  finite visits
                </p>
              </CardContent>
            </Card>
          )
        })}
    </div>
  )
}
