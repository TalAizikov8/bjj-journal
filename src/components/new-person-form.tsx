"use client";

import { useActionState } from "react";
import { createUserAction } from "@/lib/actions/auth";
import type { ActionResult } from "@/lib/types";

export function NewPersonForm() {
  const [state, action, pending] = useActionState(createUserAction, null as ActionResult | null);
  return (
    <form className="card stack" action={action}>
      <h2>Add a person</h2>
      <p className="help">Share the password yourself. Email is not sent, because no mail service is configured.</p>
      <label className="field"><span>Name</span><input className="input" name="name" required /></label>
      <label className="field"><span>Email</span><input className="input" name="email" type="email" required /></label>
      <label className="field"><span>Role</span>
        <select className="select" name="role" defaultValue="editor">
          <option value="admin">Administrator</option>
          <option value="editor">Instructor</option>
          <option value="viewer">Viewer</option>
        </select>
      </label>
      <label className="field"><span>Temporary password</span><input className="input" name="password" type="text" minLength={10} required /></label>
      {state?.error ? <p className="form-error">{state.error}</p> : null}
      {state?.message ? <p className="meta">{state.message}</p> : null}
      <button className="btn btn-primary" disabled={pending} type="submit">Add person</button>
    </form>
  );
}
