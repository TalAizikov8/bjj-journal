import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { Logo } from "@/components/logo";
import { ensureAppReady } from "@/lib/bootstrap";
import { getCurrentUser } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { userCount } from "@/lib/services/users";
import { one } from "@/lib/query";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await ensureAppReady();
  if (userCount() === 0) redirect("/setup");
  if (await getCurrentUser()) redirect("/dashboard");
  const settings = getSettings();
  const next = one((await searchParams).next);
  return (
    <main className="auth">
      <section className="auth-story">
        <div>
          <Logo />
          <div className="kicker" style={{ marginTop: 16 }}>{settings.siteName}</div>
          <h1>Every class points at the same technique.</h1>
        </div>
        <div className="stack">
          <p>Record the session. Pick techniques from one library. Find the video again months later.</p>
          <p className="meta">A technique is created once. Classes, systems and search all use that record.</p>
        </div>
      </section>
      <section className="auth-card">
        <LoginForm nextPath={next} />
        <p className="meta" style={{ marginTop: 16 }}>
          First time here? <Link href="/setup">Create the administrator</Link>
        </p>
      </section>
    </main>
  );
}
