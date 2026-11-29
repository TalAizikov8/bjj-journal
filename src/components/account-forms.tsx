"use client";

import { useActionState } from "react";
import { changePasswordAction, updateAccountAction } from "@/lib/actions/auth";
import type { ActionResult } from "@/lib/types";

export function AccountForms({ name, email }: { name: string; email: string }) {
  const [profile, saveProfile, profilePending] = useActionState(updateAccountAction, null as ActionResult | null);
  const [password, savePassword, passwordPending] = useActionState(changePasswordAction, null as ActionResult | null);
  return (
    <div className="grid-2">
      <form className="card stack" action={saveProfile}>
        <h2>Your details</h2>
        <label className="field"><span>Name</span><input className="input" name="name" defaultValue={name} required /></label>
        <label className="field"><span>Email</span><input className="input" name="email" type="email" defaultValue={email} required /></label>
        {profile?.error ? <p className="form-error">{profile.error}</p> : null}
        {profile?.message ? <p className="meta">{profile.message}</p> : null}
        <button className="btn btn-primary" disabled={profilePending} type="submit">Save</button>
      </form>
      <form className="card stack" action={savePassword}>
        <h2>Password</h2>
        <label className="field"><span>Current password</span><input className="input" name="currentPassword" type="password" required /></label>
        <label className="field"><span>New password</span><input className="input" name="nextPassword" type="password" minLength={10} required /></label>
        {password?.error ? <p className="form-error">{password.error}</p> : null}
        {password?.message ? <p className="meta">{password.message}</p> : null}
        <button className="btn" disabled={passwordPending} type="submit">Change password</button>
      </form>
      <section className="card stack">
        <h2>This browser</h2>
        <div className="row">
          <button className="btn btn-small" type="button" onClick={() => setTheme("dark")}>Dark</button>
          <button className="btn btn-small" type="button" onClick={() => setTheme("light")}>Light</button>
          <button className="btn btn-small" type="button" onClick={() => setTheme("system")}>System</button>
        </div>
        <div className="row">
          {(["gold", "moss", "clay", "steel"] as const).map((accent) => (
            <button key={accent} className="btn btn-small" type="button" onClick={() => { localStorage.setItem("bjj-accent", accent); document.documentElement.dataset.accent = accent; }}>{accent}</button>
          ))}
        </div>
      </section>
    </div>
  );
}

function setTheme(value: string) {
  localStorage.setItem("bjj-theme", value);
  const resolved = value === "system" ? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : value;
  document.documentElement.dataset.theme = resolved;
}
