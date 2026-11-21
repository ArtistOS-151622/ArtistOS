import { NextResponse } from "next/server"

const ARTIST_SESSION_COOKIE = "artist_session"

export async function POST() {
  const response = NextResponse.json({ success: true })

  const options = {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: 0,
  }

  // Raw headers: response.cookies keys by name, but both the host-only cookie and the
  // shared-domain one (COOKIE_DOMAIN, which proxy.ts migrates sessions to) must go.
  response.cookies.set(ARTIST_SESSION_COOKIE, "", options)
  const domain = process.env.COOKIE_DOMAIN
  if (domain) {
    response.headers.append(
      "Set-Cookie",
      `${ARTIST_SESSION_COOKIE}=; Domain=${domain}; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax${options.secure ? "; Secure" : ""}`
    )
  }

  return response
}
