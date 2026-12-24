import { NextResponse } from "next/server"
import { db, getDbErrorCode } from "@/lib/db"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise((_, reject) => setTimeout(() => reject(new Error("Sin respuesta en 2 s")), 2000)),
    ])
    return NextResponse.json(
      { status: "ok", timestamp: new Date().toISOString() },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (error) {
    console.error("Health check error:", error)
    return NextResponse.json(
      { status: "error", code: getDbErrorCode(error), timestamp: new Date().toISOString() },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    )
  }
}