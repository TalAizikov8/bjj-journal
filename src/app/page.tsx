import { redirect } from "next/navigation";
import { ensureAppReady } from "@/lib/bootstrap";
import { userCount } from "@/lib/services/users";

export default async function HomePage() {
  await ensureAppReady();
  if (userCount() === 0) redirect("/setup");
  redirect("/dashboard");
}
