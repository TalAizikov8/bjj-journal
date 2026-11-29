"use client";

import { useActionState } from "react";
import { loginAction, setupAction } from "@/lib/actions/auth";
import type { ActionResult } from "@/lib/types";

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const [state, action, pending] = useActionState(loginAction, null as ActionResult | null);
  return (
    <form className="card stack" action={action}>
      <div className="kicker">Sign in</div>
      <h2>Welcome back</h2>
      <input type="hidden" name="next" value={nextPath || "/dashboard"} />
      <label className="field"><span>Email</span><input className="input" name="email" type="email" autoComplete="username" required /></label>
      <label className="field"><span>Password</span><input className="input" name="password" type="password" autoComplete="current-password" required /></label>
      {state?.error ? <p className="form-error">{state.error}</p> : null}
      <button className="btn btn-primary" disabled={pending} type="submit">{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

export function SetupForm() {
  const [state, action, pending] = useActionState(setupAction, null as ActionResult | null);
  return (
    <form className="card stack" action={action}>
      <div className="kicker">First administrator</div>
      <h2>This journal is yours</h2>
      <p className="help">Choose a password of at least 10 characters. It stays on this server. There is no default password.</p>
      <label className="field"><span>Your name</span><input className="input" name="name" required /></label>
      <label className="field"><span>Email</span><input className="input" name="email" type="email" required /></label>
      <label className="field"><span>Password</span><input className="input" name="password" type="password" minLength={10} required /></label>
      {state?.error ? <p className="form-error">{state.error}</p> : null}
      <button className="btn btn-primary" disabled={pending} type="submit">{pending ? "Creating…" : "Create administrator"}</button>
    </form>
  );
}
