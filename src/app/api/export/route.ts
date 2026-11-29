import { NextResponse } from "next/server";
import { ensureAppReady } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/session";
import { exportPortable } from "@/lib/services/portable";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensureAppReady();
  const user = await getCurrentUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Only an administrator can export the journal." }, { status: 403 });
  }
  const body = JSON.stringify(exportPortable(), null, 2);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": "attachment; filename=bjj-journal.json",
    },
  });
}
