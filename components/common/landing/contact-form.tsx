"use client"

import { CheckCircle2, Loader2, Mail, MessageSquareText, Send, UserRound } from "lucide-react"
import { useState } from "react"

import { InternationalPhoneInput } from "@/components/common/shared/international-phone-input"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { api, getErrorMessage } from "@/lib/api"
import { cn } from "@/lib/utils"

// Mirrors server/src/modules/contact/contact.validation.js.
const NAME_MAX = 100
const MESSAGE_MAX = 2000
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CONTACT_ENDPOINT = "/api/public/contact"

type ContactFields = { name: string; phone: string; email: string; message: string }
type FieldErrors = Partial<Record<keyof ContactFields, string>>

const emptyContactForm: ContactFields = { name: "", phone: "", email: "", message: "" }

function validate(form: ContactFields, phoneValid: boolean): FieldErrors {
  const errors: FieldErrors = {}
  const name = form.name.trim()
  const email = form.email.trim()
  const message = form.message.trim()

  if (!name) errors.name = "Name is required."
  else if (name.length > NAME_MAX) errors.name = `Name must be at most ${NAME_MAX} characters.`
  if (!form.phone.trim()) errors.phone = "Phone number is required."
  else if (!phoneValid) errors.phone = "Enter a valid phone number."
  if (email && !EMAIL_PATTERN.test(email)) errors.email = "Please enter a valid email address."
  if (!message) errors.message = "Message is required."
  else if (message.length > MESSAGE_MAX) errors.message = `Message must be at most ${MESSAGE_MAX} characters.`
  return errors
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="px-1 text-xs text-red-500" role="alert">
      {message}
    </p>
  )
}

const labelClass = "block text-xs font-semibold text-slate-500"
const iconClass = "pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400"

/** Landing page "Contact us" form: name, phone, optional email, message → POST /api/public/contact. */
export function ContactForm({ className }: { className?: string }) {
  const [form, setForm] = useState<ContactFields>(emptyContactForm)
  const [phoneValid, setPhoneValid] = useState(false)
  // Hidden honeypot: bots fill every field, people never see this one.
  const [website, setWebsite] = useState("")
  const [errors, setErrors] = useState<FieldErrors>({})
  const [submitError, setSubmitError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  const update = (field: keyof ContactFields, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }))
    if (submitError) setSubmitError("")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors = validate(form, phoneValid)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length) return

    setSubmitting(true)
    setSubmitError("")
    try {
      await api.post(CONTACT_ENDPOINT, {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim() || undefined,
        message: form.message.trim(),
        website,
      })
      setForm(emptyContactForm)
      setSent(true)
    } catch (err) {
      setSubmitError(getErrorMessage(err, "Couldn't send your message. Please try again."))
    } finally {
      setSubmitting(false)
    }
  }

  if (sent) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center rounded-2xl border border-[#edf0fa] bg-white p-10 text-center shadow-xl shadow-[#7c3aed]/5",
          className
        )}
        role="status"
      >
        <CheckCircle2 className="size-12 text-emerald-500" />
        <h3 className="mt-4 text-xl font-semibold text-[#282a47]">Message sent!</h3>
        <p className="mt-2 max-w-xs text-sm leading-6 text-[#666a82]">
          Thanks for reaching out. Our team will get back to you within one business day.
        </p>
        <button
          type="button"
          onClick={() => setSent(false)}
          className="mt-6 text-sm font-semibold text-[#7c3aed] hover:underline"
        >
          Send another message
        </button>
      </div>
    )
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={cn(
        "relative space-y-4 rounded-2xl border border-[#edf0fa] bg-white p-6 shadow-xl shadow-[#7c3aed]/5 sm:p-8",
        className
      )}
    >
      <div className="space-y-1.5">
        <label htmlFor="contact-name" className={labelClass}>
          Name *
        </label>
        <div className="relative">
          <UserRound className={iconClass} />
          <Input
            id="contact-name"
            name="name"
            autoComplete="name"
            placeholder="Your full name"
            maxLength={NAME_MAX}
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "contact-name-error" : undefined}
            className="h-12 pl-10"
          />
        </div>
        <FieldError id="contact-name-error" message={errors.name} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <InternationalPhoneInput
          id="contact-phone"
          label="Phone number"
          required
          value={form.phone}
          onChange={(number) => update("phone", number)}
          onValidityChange={setPhoneValid}
          error={errors.phone}
        />

        <div className="min-w-0 space-y-1.5">
          <label htmlFor="contact-email" className={labelClass}>
            Email <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <div className="relative">
            <Mail className={iconClass} />
            <Input
              id="contact-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => update("email", e.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? "contact-email-error" : undefined}
              className="h-12 pl-10"
            />
          </div>
          <FieldError id="contact-email-error" message={errors.email} />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="contact-message" className={labelClass}>
          Message *
        </label>
        <div className="relative">
          <MessageSquareText className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-slate-400" />
          <Textarea
            id="contact-message"
            name="message"
            rows={5}
            placeholder="How can we help you?"
            maxLength={MESSAGE_MAX}
            value={form.message}
            onChange={(e) => update("message", e.target.value)}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={errors.message ? "contact-message-error" : undefined}
            className="min-h-32 resize-none pl-10 aria-invalid:border-red-400"
          />
        </div>
        <FieldError id="contact-message-error" message={errors.message} />
      </div>

      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="contact-website">Website</label>
        <input
          id="contact-website"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      {submitError ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600" role="alert">
          {submitError}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[#7c3aed] px-5 text-sm font-semibold text-white shadow-lg shadow-[#7c3aed]/20 transition hover:bg-[#6d28d9] disabled:cursor-not-allowed disabled:opacity-70"
      >
        {submitting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        {submitting ? "Sending…" : "Send message"}
      </button>
    </form>
  )
}
