import { createDbClient } from "#src/integrations/supabase.js"
import { CONTACT_STATUSES, validateContactMessage } from "#src/modules/contact/contact.validation.js"
import { ApiError, badRequest, notFound } from "#src/utils/api-error.js"

const PAGE_SIZE = 20
const SUCCESS_RESPONSE = Object.freeze({ success: true, message: "Thanks! We'll get back to you soon." })

// --- public ------------------------------------------------------------------------------

/** Saves a landing page contact message (read in /admin/contacts). */
export async function createContactMessage(input) {
  const result = validateContactMessage(input)
  // Honeypot hit: look successful so bots don't retry, but store nothing.
  if (result.spam) return SUCCESS_RESPONSE
  if (result.error) throw badRequest(result.error)

  const { error } = await createDbClient().from("contact_messages").insert(result.data)
  if (error) throw new ApiError(500, "Couldn't send your message. Please try again.", { cause: error })

  return SUCCESS_RESPONSE
}

// --- admin -------------------------------------------------------------------------------

/** → { messages, hasMore, counts: { new } } */
export async function listContactMessages({ search = "", status = "all", page = 1 }) {
  const supabase = createDbClient()
  const from = (page - 1) * PAGE_SIZE

  let query = supabase
    .from("contact_messages")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
  if (CONTACT_STATUSES.includes(status)) query = query.eq("status", status)
  if (search) {
    const pattern = `"%${search.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}%"`
    query = query.or(
      [`name.ilike.${pattern}`, `phone.ilike.${pattern}`, `email.ilike.${pattern}`, `message.ilike.${pattern}`].join(",")
    )
  }

  const [{ data, count, error }, newCount] = await Promise.all([
    query.range(from, from + PAGE_SIZE - 1),
    supabase.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "new"),
  ])
  if (error) throw error
  if (newCount.error) throw newCount.error

  return { messages: data ?? [], hasMore: (count ?? 0) > page * PAGE_SIZE, counts: { new: newCount.count ?? 0 } }
}

export async function setContactStatus(id, status) {
  if (!CONTACT_STATUSES.includes(status)) throw badRequest("Invalid status.")

  const { data, error } = await createDbClient()
    .from("contact_messages")
    .update({ status })
    .eq("id", id)
    .select("id")
  if (error) throw error
  if (!data?.length) throw notFound("Message not found.")

  return { status: true, message: "Message updated" }
}
