import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"

import { config } from "#src/config/env.js"
import { createAdminClient } from "#src/integrations/supabase.js"
import { formatWhatsAppPhoneNumber, sendWhatsAppTemplate } from "#src/integrations/whatsapp.js"
import { logger } from "#src/utils/logger.js"

/*
 * WhatsApp OTP for login/signup, and the admin's delete-artist 2FA.
 *
 * State lives entirely in the whatsapp_otps table (one row per phone):
 * - no limit on sends (the client enforces a 30 s resend cooldown; the per-IP auth
 *   rate limit in middlewares/rate-limit.js still applies),
 * - max 3 wrong attempts per code, then the user must resend. Numbers are never
 *   locked; `locked_until` is cleared on every send and successful verify.
 */

export const OTP_EXPIRY_MINUTES = 10
export const OTP_COOLDOWN_SECONDS = 30
export const MAX_OTP_ATTEMPTS = 3
export const MAX_ATTEMPTS_PER_OTP = 3
export const TEST_USER_OTP = "123456"
export const ADMIN_SECURITY_PHONE = "9313202075"

const OTP_TEMPLATE = "artistos_welcome"
const REGISTRATION_TOKEN_TTL_MS = 60 * 60 * 1000
const REGISTRATION_PURPOSE = "register_profile"
const OTP_TABLE = "whatsapp_otps"

const log = logger.child({ feature: "otp" })

/** Last 10 digits: the form phones are stored in. */
const normalizePhone = (phone) => String(phone).replace(/\D/g, "").slice(-10)

export async function isTestUser(phone, existingSupabase) {
  if (!phone) return false
  const clean = normalizePhone(phone)
  if (clean.length !== 10) return false

  try {
    const supabase = existingSupabase || createAdminClient()
    const { data: user } = await supabase.from("users").select("is_test_user").eq("phone", clean).maybeSingle()
    return Boolean(user?.is_test_user)
  } catch (err) {
    log.error({ name: err instanceof Error ? err.name : undefined }, "test-account lookup failed")
    return false
  }
}

export function generate6DigitOtp() {
  return String((randomBytes(4).readUInt32BE(0) % 900000) + 100000)
}

export function hashOtp(otp) {
  return createHash("sha256").update(otp.trim()).digest("hex")
}

// --- Signed state tokens (base64url(payload).base64url(hmac)) ---------------------------

function signState(payload) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url")
  const signature = createHmac("sha256", config.jwtSecret).update(encoded).digest("base64url")
  return `${encoded}.${signature}`
}

function readState(token) {
  const [encoded, signature] = String(token).split(".")
  if (!encoded || !signature) return null

  const expected = createHmac("sha256", config.jwtSecret).update(encoded).digest("base64url")
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return null
  }
  return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"))
}

/** HMAC-signed { phone, otpHash, exp }: tamper-proof OTP state without the database. */
export function createOtpStateToken(phone, otpHash, expiresAtMs) {
  return signState({ phone, otpHash, exp: expiresAtMs })
}

export function verifyOtpStateToken(token, phone, otp) {
  try {
    const payload = readState(token)
    if (!payload || payload.phone !== phone || Date.now() > payload.exp) return false
    return hashOtp(otp) === payload.otpHash
  } catch {
    return false
  }
}

/** Proof the phone was verified, valid 1 hour, for completing the studio profile. */
export function createRegistrationToken(phone) {
  return signState({ phone, purpose: REGISTRATION_PURPOSE, exp: Date.now() + REGISTRATION_TOKEN_TTL_MS })
}

export function verifyRegistrationToken(token) {
  try {
    const payload = readState(token)
    if (!payload || payload.purpose !== REGISTRATION_PURPOSE || Date.now() > payload.exp) return null
    if (!payload.phone || typeof payload.phone !== "string") return null
    return { phone: payload.phone }
  } catch {
    return null
  }
}

// --- Sending -------------------------------------------------------------------------------

export async function sendOtpToWhatsApp(phone, otp) {
  const formattedPhone = formatWhatsAppPhoneNumber(phone)
  if (!formattedPhone) return { success: false, error: "Invalid mobile number" }

  return sendWhatsAppTemplate({
    to: formattedPhone,
    templateName: OTP_TEMPLATE,
    languageCode: config.whatsapp.templateLang,
    bodyParameters: [`your OTP is: ${otp}`],
  })
}

/** Admin 2FA for deleting an artist, sent to ADMIN_SECURITY_PHONE. Skipped (success) in dev without a token. */
export async function sendAdminDeleteOtp(otp) {
  const formattedPhone = formatWhatsAppPhoneNumber(ADMIN_SECURITY_PHONE)
  if (!formattedPhone) return { success: false, error: "Invalid admin mobile number" }

  if (!config.whatsapp.accessToken && !config.isProduction) return { success: true }

  return sendWhatsAppTemplate({
    to: formattedPhone,
    templateName: OTP_TEMPLATE,
    languageCode: config.whatsapp.templateLang,
    bodyParameters: [`this is admin otp for delete artist: ${otp}`],
  })
}

// --- Database state ------------------------------------------------------------------------

/** → { isLocked: false, sendCount, canResend: true }. Numbers are never locked and sends are unlimited. */
export async function checkPhoneLockoutStatus(phone) {
  const clean = normalizePhone(phone)
  try {
    const { data: record } = await createAdminClient()
      .from(OTP_TABLE)
      .select("send_count")
      .eq("phone", clean)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()

    const sendCount = typeof record?.send_count === "number" ? record.send_count : 0
    return { isLocked: false, sendCount, canResend: true }
  } catch {
    return { isLocked: false, sendCount: 0, canResend: true }
  }
}

export async function clearPhoneLockout(phone) {
  try {
    await createAdminClient().from(OTP_TABLE).delete().eq("phone", normalizePhone(phone))
  } catch {
    // Best effort.
  }
}

/**
 * Stores a newly generated OTP (one row per phone; older duplicates are removed).
 * No send limit: every call replaces the code and resets its attempts.
 * → { success, error?, sendCount, canResend }
 */
export async function persistOtpInDatabase(phone, otpHash, expiresAt) {
  const clean = normalizePhone(phone)

  try {
    const supabase = createAdminClient()
    const { data: existingRecords, error: queryErr } = await supabase
      .from(OTP_TABLE)
      .select("id, send_count")
      .eq("phone", clean)
      .order("created_at", { ascending: false })

    if (queryErr) log.warn({ code: queryErr.code }, "OTP lookup failed")

    const baseColumns = { otp_hash: otpHash, expires_at: expiresAt.toISOString(), verified: false, attempts: 0 }

    if (existingRecords && existingRecords.length > 0) {
      const primary = existingRecords[0]
      // Informational only (no limit is enforced on it).
      const nextSendCount = (typeof primary.send_count === "number" ? primary.send_count : 0) + 1
      const { error: updateErr } = await supabase
        .from(OTP_TABLE)
        .update({
          ...baseColumns,
          send_count: nextSendCount,
          locked_until: null,
          last_sent_at: new Date().toISOString(),
        })
        .eq("id", primary.id)

      if (updateErr) {
        // Older schema without send_count/locked_until/last_sent_at.
        log.warn({ code: updateErr.code }, "extended OTP update failed; using base columns")
        await supabase.from(OTP_TABLE).update(baseColumns).eq("id", primary.id)
      }

      if (existingRecords.length > 1) {
        await supabase
          .from(OTP_TABLE)
          .delete()
          .in(
            "id",
            existingRecords.slice(1).map((record) => record.id)
          )
      }

      return { success: true, sendCount: nextSendCount, canResend: true }
    }

    const { error: insertErr } = await supabase.from(OTP_TABLE).insert({
      phone: clean,
      ...baseColumns,
      send_count: 1,
      locked_until: null,
      last_sent_at: new Date().toISOString(),
    })

    if (insertErr) {
      log.warn({ code: insertErr.code }, "extended OTP insert failed; using base columns")
      await supabase.from(OTP_TABLE).insert({ phone: clean, ...baseColumns })
    }

    return { success: true, sendCount: 1, canResend: true }
  } catch (err) {
    log.error({ name: err instanceof Error ? err.name : undefined }, "OTP storage failure")
    return {
      success: false,
      error: "Database error while storing OTP. Please try again.",
      sendCount: 0,
      canResend: true,
    }
  }
}

/**
 * Checks a code against the stored hash, counting wrong attempts. After
 * MAX_ATTEMPTS_PER_OTP wrong tries the code is disabled and the user must resend.
 * → { valid, reason?, needsResend?, attemptsRemaining? }
 */
export async function verifyOtpInDatabase(phone, otp) {
  const clean = normalizePhone(phone)

  try {
    const supabase = createAdminClient()
    const { data: record, error } = await supabase
      .from(OTP_TABLE)
      .select("*")
      .eq("phone", clean)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) {
      log.warn({ code: error.code }, "OTP verification lookup failed")
      return { valid: false, reason: "Database error. Please try again." }
    }
    if (!record) return { valid: false, reason: "No active OTP found. Please request a new OTP." }

    if (new Date(record.expires_at).getTime() < Date.now()) {
      return { valid: false, reason: "OTP has expired. Please request a new one." }
    }

    const attempts = typeof record.attempts === "number" ? record.attempts : 0

    // This code is already out of attempts.
    if (attempts >= MAX_ATTEMPTS_PER_OTP) {
      return {
        valid: false,
        needsResend: true,
        reason: "3 incorrect attempts. This OTP is disabled. Please click 'Resend OTP' to request a new code.",
        attemptsRemaining: 0,
      }
    }

    if (hashOtp(otp) !== record.otp_hash) {
      const newAttempts = attempts + 1

      if (newAttempts < MAX_ATTEMPTS_PER_OTP) {
        await supabase.from(OTP_TABLE).update({ attempts: newAttempts }).eq("id", record.id)
        const remaining = MAX_ATTEMPTS_PER_OTP - newAttempts
        return {
          valid: false,
          attemptsRemaining: remaining,
          reason: `Incorrect OTP. ${remaining} attempt${remaining > 1 ? "s" : ""} remaining.`,
        }
      }

      // Code exhausted: require a resend.
      await supabase.from(OTP_TABLE).update({ attempts: newAttempts }).eq("id", record.id)
      return {
        valid: false,
        needsResend: true,
        reason:
          "Incorrect OTP. You have exhausted all 3 attempts for this code. Please click 'Resend OTP' to request a new code.",
        attemptsRemaining: 0,
      }
    }

    await supabase.from(OTP_TABLE).update({ verified: true, attempts: 0, locked_until: null }).eq("id", record.id)
    return { valid: true }
  } catch (err) {
    log.warn({ name: err instanceof Error ? err.name : undefined }, "OTP verification failure")
    return { valid: false, reason: "Database error during verification. Please try again." }
  }
}
