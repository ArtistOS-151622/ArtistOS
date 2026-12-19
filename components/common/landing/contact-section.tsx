import { Clock, Mail, Phone } from "lucide-react"

import { ContactForm } from "@/components/common/landing/contact-form"

const SUPPORT_EMAIL = "artistoscrm@gmail.com"
const SUPPORT_PHONE = "+91 8320620125"

const contactDetails = [
  { icon: Mail, label: "Email", value: SUPPORT_EMAIL, href: `mailto:${SUPPORT_EMAIL}` },
  { icon: Phone, label: "Phone", value: SUPPORT_PHONE, href: `tel:${SUPPORT_PHONE.replaceAll(" ", "")}` },
  { icon: Clock, label: "Hours", value: "Mon–Sat, 10:00 AM – 7:00 PM IST" },
]

/** Landing page "Contact us" section (#contact): contact details + message form. */
export function ContactSection() {
  return (
    <section id="contact" className="scroll-mt-6 px-6 py-16 sm:px-12 lg:px-20">
      <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1fr_1.15fr] lg:gap-16">
        <div data-reveal="slide-right">
          <p className="text-sm font-semibold text-primary">Contact us</p>
          <h2 className="mt-3 text-4xl font-semibold tracking-tight text-[#282a47] sm:text-5xl">
            Let&apos;s talk about your business
          </h2>
          <p className="mt-5 max-w-md leading-7 text-[#666a82]">
            Questions about features, pricing, or a custom plan for your salon or academy? Send us a message and our
            team will get back to you.
          </p>

          <ul className="mt-8 space-y-4">
            {contactDetails.map(({ icon: Icon, label, value, href }) => (
              <li key={label} className="flex items-center gap-4">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#f5f3ff] text-[#7c3aed]">
                  <Icon className="size-5" />
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                  {href ? (
                    <a href={href} className="text-sm font-medium text-[#282a47] hover:text-[#7c3aed]">
                      {value}
                    </a>
                  ) : (
                    <p className="text-sm font-medium text-[#282a47]">{value}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div data-reveal="slide-left">
          <ContactForm />
        </div>
      </div>
    </section>
  )
}
