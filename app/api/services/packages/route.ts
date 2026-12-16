import { NextResponse, type NextRequest } from "next/server"
import { getArtistSession } from "@/lib/auth/session"
import { checkIsReadOnly } from "@/lib/auth/subscription"
import { createAdminClient } from "@/lib/supabase/admin"

async function handle(request: NextRequest) {
  const session = getArtistSession(request)
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  const db = createAdminClient()
  if (request.method === "POST" && await checkIsReadOnly(db, session.id)) {
    return NextResponse.json({ error: "Subscription expired" }, { status: 403 })
  }
  const x = request.method === "GET"
    ? { action: "list", customer: request.nextUrl.searchParams.get("customer") }
    : await request.json()
  const { data, error } = await db.rpc("package_action", { u: session.id, x })
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json(data)
}

export { handle as GET, handle as POST }
