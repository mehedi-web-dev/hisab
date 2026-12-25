import { NextResponse } from "next/server";
import { pingDatabase } from "@/lib/db/mongodb";

export async function GET() {
  try {
    const ok = await pingDatabase();
    if (!ok) {
      return NextResponse.json(
        { status: "degraded", database: "disconnected" },
        { status: 503 }
      );
    }
    return NextResponse.json({ status: "ok", database: "connected" });
  } catch {
    return NextResponse.json(
      { status: "degraded", database: "disconnected" },
      { status: 503 }
    );
  }
}
