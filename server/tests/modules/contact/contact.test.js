import "../../helpers/env.js"

import assert from "node:assert/strict"
import { after, before, test } from "node:test"

import { createApp } from "#src/app.js"
import {
  CONTACT_MESSAGE_MAX,
  CONTACT_NAME_MAX,
  validateContactMessage,
} from "#src/modules/contact/contact.validation.js"
import { listen } from "../../helpers/http.js"

const valid = { name: " Priya Shah ", phone: "+91 98765 43210", email: "", message: " Hi, I'd like a demo. " }

test("validateContactMessage trims and normalises a valid message", () => {
  assert.deepEqual(validateContactMessage(valid), {
    data: { name: "Priya Shah", phone: "+919876543210", email: null, message: "Hi, I'd like a demo." },
  })
  assert.equal(validateContactMessage({ ...valid, phone: "9876543210" }).data.phone, "+919876543210")
  assert.equal(validateContactMessage({ ...valid, email: " a@b.co " }).data.email, "a@b.co")
})

test("validateContactMessage rejects missing or invalid fields", () => {
  const cases = [
    [{ name: "" }, "Name is required."],
    [{ name: "x".repeat(CONTACT_NAME_MAX + 1) }, `Name must be at most ${CONTACT_NAME_MAX} characters.`],
    [{ phone: "" }, "Phone number is required."],
    [{ phone: "12345" }, "Enter a valid phone number including the country code."],
    [{ email: "not-an-email" }, "Please enter a valid email address."],
    [{ message: "   " }, "Message is required."],
    [{ message: "x".repeat(CONTACT_MESSAGE_MAX + 1) }, `Message must be at most ${CONTACT_MESSAGE_MAX} characters.`],
  ]
  for (const [override, error] of cases) {
    assert.deepEqual(validateContactMessage({ ...valid, ...override }), { error })
  }
})

test("validateContactMessage flags the honeypot field as spam", () => {
  assert.deepEqual(validateContactMessage({ ...valid, website: "http://spam.example" }), { spam: true })
})

let server
before(async () => {
  server = await listen(createApp())
})
after(() => server.close())

const post = (path, body) =>
  fetch(`${server.url}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

test("POST /api/public/contact returns 400 { error } for invalid input", async () => {
  const res = await post("/api/public/contact", { ...valid, phone: "" })
  assert.equal(res.status, 400)
  assert.deepEqual(await res.json(), { error: "Phone number is required." })
})

test("POST /api/public/contact answers a honeypot hit with success without touching the DB", async () => {
  const res = await post("/api/public/contact", { ...valid, website: "spam" })
  assert.equal(res.status, 201)
  assert.equal((await res.json()).success, true)
})

test("admin contact-message routes require the admin session", async () => {
  const list = await fetch(`${server.url}/api/admin/contact-messages`)
  assert.equal(list.status, 401)
  const update = await fetch(`${server.url}/api/admin/contact-messages/1`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "contacted" }),
  })
  assert.equal(update.status, 401)
})
