"use client"

import { format } from "date-fns"
import { ChevronDown, Inbox, Loader2, Mail, Phone, Search } from "lucide-react"
import { useEffect, useState } from "react"

import { useHeaderContext } from "@/components/common/dashboard/dashboard-header-context"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { api, getErrorMessage } from "@/lib/api"
import { cn } from "@/lib/utils"

const CONTACT_STATUSES = ["new", "contacted", "closed"] as const
type ContactStatus = (typeof CONTACT_STATUSES)[number]
type StatusFilter = ContactStatus | "all"

type ContactMessage = {
  id: number
  name: string
  phone: string
  email: string | null
  message: string
  status: ContactStatus
  created_at: string
}

type ContactListResponse = { messages: ContactMessage[]; hasMore: boolean; counts: { new: number } }

const SEARCH_DEBOUNCE_MS = 300

const statusLabels: Record<StatusFilter, string> = {
  all: "All messages",
  new: "New",
  contacted: "Contacted",
  closed: "Closed",
}

const statusStyles: Record<ContactStatus, string> = {
  new: "bg-red-50 text-red-700",
  contacted: "bg-amber-50 text-amber-700",
  closed: "bg-emerald-50 text-emerald-700",
}

async function fetchContactPage(page: number, status: StatusFilter, search: string) {
  const { data } = await api.get<ContactListResponse>("/api/admin/contact-messages", {
    params: { page, status, search: search || undefined },
  })
  return data
}

export default function AdminContactsPage() {
  const { setTitle } = useHeaderContext()
  const [messages, setMessages] = useState<ContactMessage[]>([])
  const [newCount, setNewCount] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState("")
  const [search, setSearch] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [updatingId, setUpdatingId] = useState<number | null>(null)

  useEffect(() => {
    setTitle("Contact Messages")
  }, [setTitle])

  useEffect(() => {
    const value = search.trim()
    if (value === debouncedSearch) return
    const timer = setTimeout(() => {
      setLoading(true)
      setDebouncedSearch(value)
    }, SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [search, debouncedSearch])

  const changeStatusFilter = (value: StatusFilter) => {
    if (value === statusFilter) return
    setLoading(true)
    setStatusFilter(value)
  }

  const applyPage = (data: ContactListResponse, nextPage: number) => {
    setMessages((prev) => (nextPage === 1 ? data.messages : [...prev, ...data.messages]))
    setHasMore(data.hasMore)
    setNewCount(data.counts.new)
    setPage(nextPage)
    setError("")
  }

  useEffect(() => {
    let cancelled = false
    fetchContactPage(1, statusFilter, debouncedSearch)
      .then((data) => !cancelled && applyPage(data, 1))
      .catch((err) => !cancelled && setError(getErrorMessage(err, "Couldn't load contact messages.")))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [statusFilter, debouncedSearch])

  const loadMore = async () => {
    setLoadingMore(true)
    try {
      applyPage(await fetchContactPage(page + 1, statusFilter, debouncedSearch), page + 1)
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't load more messages."))
    } finally {
      setLoadingMore(false)
    }
  }

  const updateStatus = async (contact: ContactMessage, status: ContactStatus) => {
    if (contact.status === status) return
    setUpdatingId(contact.id)
    setError("")
    try {
      await api.put(`/api/admin/contact-messages/${contact.id}`, { status })
      setMessages((prev) =>
        prev
          .map((m) => (m.id === contact.id ? { ...m, status } : m))
          .filter((m) => statusFilter === "all" || m.status === statusFilter)
      )
      setNewCount((count) => count + (status === "new" ? 1 : 0) - (contact.status === "new" ? 1 : 0))
    } catch (err) {
      setError(getErrorMessage(err, "Couldn't update the message."))
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="flex h-full flex-col space-y-6 pb-12">
      <div className="flex flex-col items-start justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
        <div className="relative w-full sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            placeholder="Search by name, phone, email or message..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-10"
          />
        </div>
        <div className="flex w-full items-center gap-3 sm:w-auto">
          <span className="whitespace-nowrap text-xs font-semibold text-slate-500">{newCount} new</span>
          <DropdownMenu>
            <DropdownMenuTrigger
              className={cn(
                buttonVariants({ variant: "outline" }),
                "flex h-10 w-full justify-between gap-2 rounded-xl border-slate-200 bg-white px-3 font-normal text-slate-700 shadow-sm sm:w-44"
              )}
            >
              <span className="flex items-center gap-2">
                <Inbox className="size-4 text-slate-400" />
                {statusLabels[statusFilter]}
              </span>
              <ChevronDown className="size-4 text-slate-400" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48 rounded-xl">
              <DropdownMenuRadioGroup value={statusFilter} onValueChange={(v) => changeStatusFilter(v as StatusFilter)}>
                {(["all", ...CONTACT_STATUSES] as const).map((value) => (
                  <DropdownMenuRadioItem key={value} value={value} className="rounded-lg">
                    {statusLabels[value]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {error ? <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">{error}</p> : null}

      {loading ? (
        <div className="flex h-[40vh] items-center justify-center">
          <Loader2 className="size-8 animate-spin text-slate-400" />
        </div>
      ) : messages.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-[2rem] border border-slate-200 bg-white px-6 py-16 text-center text-slate-500 shadow-sm">
          <div className="rounded-full bg-slate-50 p-4">
            <Inbox className="size-8 text-slate-300" />
          </div>
          <p>No contact messages found.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {messages.map((contact) => (
            <article key={contact.id} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900">{contact.name}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500">
                    <a href={`tel:${contact.phone}`} className="flex items-center gap-1.5 hover:text-[#7c3aed]">
                      <Phone className="size-3.5 text-slate-400" /> {contact.phone}
                    </a>
                    {contact.email ? (
                      <a href={`mailto:${contact.email}`} className="flex items-center gap-1.5 hover:text-[#7c3aed]">
                        <Mail className="size-3.5 text-slate-400" /> {contact.email}
                      </a>
                    ) : null}
                    <span>{format(new Date(contact.created_at), "MMM d, yyyy · h:mm a")}</span>
                  </div>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger
                    disabled={updatingId === contact.id}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 self-start rounded-full px-3 py-1 text-xs font-semibold capitalize",
                      statusStyles[contact.status]
                    )}
                  >
                    {updatingId === contact.id ? <Loader2 className="size-3 animate-spin" /> : null}
                    {statusLabels[contact.status]}
                    <ChevronDown className="size-3" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40 rounded-xl">
                    <DropdownMenuRadioGroup
                      value={contact.status}
                      onValueChange={(v) => updateStatus(contact, v as ContactStatus)}
                    >
                      {CONTACT_STATUSES.map((value) => (
                        <DropdownMenuRadioItem key={value} value={value} className="rounded-lg">
                          {statusLabels[value]}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <p className="mt-4 whitespace-pre-wrap break-words rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700">
                {contact.message}
              </p>
            </article>
          ))}

          {hasMore ? (
            <div className="flex justify-center pt-2">
              <Button variant="outline" onClick={loadMore} disabled={loadingMore} className="rounded-xl">
                {loadingMore ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Load more
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
