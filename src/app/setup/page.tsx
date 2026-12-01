import { redirect } from "next/navigation";
import { SetupForm } from "@/components/login-form";
import { Logo } from "@/components/logo";
import { ensureAppReady } from "@/lib/bootstrap";
import { getSettings } from "@/lib/settings";
import { userCount } from "@/lib/services/users";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  await ensureAppReady();
  if (userCount() > 0) redirect("/login");
  const settings = getSettings();
  return (
    <main className="auth">
      <section className="auth-story">
        <div>
          <Logo />
          <div className="kicker" style={{ marginTop: 16 }}>{settings.siteName}</div>
          <h1>Set up the person who keeps the notes.</h1>
        </div>
        <p>You can add other instructors later. Viewers can read published classes without being able to change them.</p>
      </section>
      <section className="auth-card">
        <SetupForm />
      </section>
    </main>
  );
}
