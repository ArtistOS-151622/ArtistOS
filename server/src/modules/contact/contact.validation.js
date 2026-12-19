import { normalizeE164Phone } from "#src/shared/phone.js"

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const CONTACT_NAME_MAX = 100
export const CONTACT_MESSAGE_MAX = 2000
export const CONTACT_STATUSES = Object.freeze(["new", "contacted", "closed"])

const trimmed = (value) => (typeof value === "string" ? value.trim() : "")

/**
 * Landing page "Contact us" body. → { data } | { error } | { spam: true }
 * data: { name, phone (E.164), email | null, message }
 * `website` is a hidden honeypot field: humans leave it empty.
 */
export function validateContactMessage(input = {}) {
  if (trimmed(input.website)) return { spam: true }

  const name = trimmed(input.name)
  const rawPhone = trimmed(input.phone)
  const phone = normalizeE164Phone(rawPhone)
  const email = trimmed(input.email) || null
  const message = trimmed(input.message)

  if (!name) return { error: "Name is required." }
  if (name.length > CONTACT_NAME_MAX) return { error: `Name must be at most ${CONTACT_NAME_MAX} characters.` }
  if (!rawPhone) return { error: "Phone number is required." }
  if (!phone) return { error: "Enter a valid phone number including the country code." }
  if (email && !EMAIL_PATTERN.test(email)) return { error: "Please enter a valid email address." }
  if (!message) return { error: "Message is required." }
  if (message.length > CONTACT_MESSAGE_MAX) {
    return { error: `Message must be at most ${CONTACT_MESSAGE_MAX} characters.` }
  }

  return { data: { name, phone, email, message } }
}
