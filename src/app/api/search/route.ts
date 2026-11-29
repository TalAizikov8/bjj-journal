import { NextResponse } from "next/server";
import { ensureAppReady } from "@/lib/bootstrap";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/session";
import { globalSearch } from "@/lib/services/catalogue";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ensureAppReady();
  const settings = getSettings();
  const user = await getCurrentUser();
  if (!user && settings.browsePolicy !== "public") {
    return NextResponse.json({ error: "Sign in to search." }, { status: 401 });
  }
  const q = new URL(request.url).searchParams.get("q") || "";
  return NextResponse.json(globalSearch(user, q));
}
