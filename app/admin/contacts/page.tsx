"use client"

import { format } from "date-fns"
import { ChevronDown, Inbox, Loader2, Mail, MessageSquareText, Phone, Search } from "lucide-react"
import { useEffect, useState } from "react"

import { AppModal } from "@/components/common/shared/app-modal"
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

function StatusPicker({
  contact,
  updating,
  onChange,
}: {
  contact: ContactMessage
  updating: boolean
  onChange: (status: ContactStatus) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={updating}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold",
          statusStyles[contact.status]
        )}
      >
        {updating ? <Loader2 className="size-3 animate-spin" /> : null}
        {statusLabels[contact.status]}
        <ChevronDown className="size-3" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-40 rounded-xl">
        <DropdownMenuRadioGroup value={contact.status} onValueChange={(v) => onChange(v as ContactStatus)}>
          {CONTACT_STATUSES.map((value) => (
            <DropdownMenuRadioItem key={value} value={value} className="rounded-lg">
              {statusLabels[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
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
  const [selected, setSelected] = useState<ContactMessage | null>(null)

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
      setSelected((prev) => (prev?.id === contact.id ? { ...prev, status } : prev))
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
      ) : (
        <div className="overflow-hidden rounded-[2rem] border border-slate-100 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-medium">Name</th>
                  <th className="px-6 py-4 font-medium">Contact</th>
                  <th className="px-6 py-4 font-medium">Message</th>
                  <th className="px-6 py-4 font-medium">Received</th>
                  <th className="px-6 py-4 font-medium">Status</th>
                  <th className="px-6 py-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {messages.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                      No contact messages found.
                    </td>
                  </tr>
                ) : (
                  messages.map((contact) => (
                    <tr key={contact.id} className="transition-colors hover:bg-slate-50/50">
                      <td className="px-6 py-4 font-medium text-slate-900">{contact.name}</td>
                      <td className="px-6 py-4">
                        <a href={`tel:${contact.phone}`} className="block text-slate-900 hover:text-[#7c3aed]">
                          {contact.phone}
                        </a>
                        {contact.email ? (
                          <a href={`mailto:${contact.email}`} className="block text-slate-500 hover:text-[#7c3aed]">
                            {contact.email}
                          </a>
                        ) : (
                          <span className="text-slate-500">N/A</span>
                        )}
                      </td>
                      <td className="max-w-xs truncate px-6 py-4 text-slate-600" title={contact.message}>
                        {contact.message}
                      </td>
                      <td className="px-6 py-4 text-slate-500">
                        {format(new Date(contact.created_at), "MMM d, yyyy · h:mm a")}
                      </td>
                      <td className="px-6 py-4">
                        <StatusPicker
                          contact={contact}
                          updating={updatingId === contact.id}
                          onChange={(status) => updateStatus(contact, status)}
                        />
                      </td>
                      <td className="px-6 py-4 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="rounded-xl bg-slate-100 text-slate-900 hover:bg-slate-200"
                          onClick={() => setSelected(contact)}
                        >
                          View Message
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {hasMore && !loading ? (
        <div className="flex justify-center">
          <Button variant="outline" onClick={loadMore} disabled={loadingMore} className="rounded-xl">
            {loadingMore ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
            Load more
          </Button>
        </div>
      ) : null}

      <AppModal
        open={selected !== null}
        title={selected?.name ?? ""}
        description={selected ? format(new Date(selected.created_at), "MMM d, yyyy · h:mm a") : undefined}
        icon={<MessageSquareText className="size-5" />}
        onClose={() => setSelected(null)}
      >
        {selected ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-500">
              <a href={`tel:${selected.phone}`} className="flex items-center gap-1.5 hover:text-[#7c3aed]">
                <Phone className="size-4 text-slate-400" /> {selected.phone}
              </a>
              {selected.email ? (
                <a href={`mailto:${selected.email}`} className="flex items-center gap-1.5 hover:text-[#7c3aed]">
                  <Mail className="size-4 text-slate-400" /> {selected.email}
                </a>
              ) : null}
            </div>
            <p className="whitespace-pre-wrap break-words rounded-2xl bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700">
              {selected.message}
            </p>
          </div>
        ) : null}
      </AppModal>
    </div>
  )
}
