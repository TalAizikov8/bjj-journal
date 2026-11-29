import { redirect } from "next/navigation";
import { ensureAppReady } from "@/lib/bootstrap";
import { userCount } from "@/lib/services/users";

export default function HomePage() {
  ensureAppReady();
  if (userCount() === 0) redirect("/setup");
  redirect("/dashboard");
}
