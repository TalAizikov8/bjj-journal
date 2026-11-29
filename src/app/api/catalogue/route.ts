import { NextResponse } from "next/server";
import { ensureAppReady } from "@/lib/bootstrap";
import { techniqueFilters } from "@/lib/catalogue-query";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/session";
import { searchTechniques } from "@/lib/services/catalogue";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await ensureAppReady();
  const settings = getSettings();
  const user = await getCurrentUser();
  if (!user && settings.browsePolicy !== "public") {
    return NextResponse.json({ error: "Sign in to use the library." }, { status: 401 });
  }
  const params = Object.fromEntries(new URL(request.url).searchParams.entries());
  const repeated = new URL(request.url).searchParams;
  const bag: Record<string, string | string[]> = { ...params };
  for (const key of ["system", "category", "gi", "type", "difficulty", "tag", "status"]) {
    const values = repeated.getAll(key);
    if (values.length) bag[key] = values;
  }
  return NextResponse.json(searchTechniques(user, techniqueFilters(bag, settings)));
}
