import { randomUUID } from "node:crypto"

const NAME_INDEX = "portfolio_folders_user_name_unique"
const BOOKING_INDEX = "portfolio_folders_user_booking_unique"

export function folderWriteMessage(error) {
  if (error.code === "23505") {
    if (error.message.includes(NAME_INDEX)) return "A folder with this name already exists"
    if (error.message.includes(BOOKING_INDEX)) return "A folder already exists for this booking"
  }
  return error.message
}

// Display numbers can be reused after booking deletion. Never attach a different
// booking's files or share link just because its folder has the requested name.
export async function insertBookingFolder(supabase, userId, bookingId, name, findByBooking) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const suffix = attempt === 0 ? "" : attempt === 1 ? ` [${bookingId}]` : ` [${randomUUID()}]`
    const candidate = Array.from(name).slice(0, 255 - suffix.length).join("") + suffix
    const { data, error } = await supabase
      .from("portfolio_folders")
      .insert({ user_id: userId, booking_id: bookingId, name: candidate, created_by: userId })
      .select("*")
      .single()
    if (!error) return data
    if (error.code !== "23505") throw new Error(error.message)

    // Concurrent uploads for the same booking should share the winning row.
    const existing = await findByBooking(supabase, userId, bookingId)
    if (existing) return existing
    if (!error.message.includes(NAME_INDEX)) throw new Error(folderWriteMessage(error))
  }
  throw new Error("Could not allocate a unique booking folder name. Please retry.")
}
