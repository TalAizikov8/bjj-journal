"use client";

import { useActionState } from "react";
import type { ActionResult } from "@/lib/types";

export function DataTools({ importAction }: { importAction: (formData: FormData) => Promise<ActionResult<{ inserted: number; skipped: number }>> }) {
  const [state, action, pending] = useActionState(async (_state: ActionResult<{ inserted: number; skipped: number }> | null, formData: FormData) => importAction(formData), null);
  return (
    <form className="card stack" action={action}>
      <h2>Import</h2>
      <p className="help">Use a file from this journal’s export. Existing records with the same id are left as they are.</p>
      <input className="input" type="file" name="file" accept="application/json,.json" required />
      {state?.error ? <p className="form-error">{state.error}</p> : null}
      {state?.ok ? <p className="meta">{state.message}</p> : null}
      <button className="btn" disabled={pending} type="submit">{pending ? "Importing…" : "Import JSON"}</button>
    </form>
  );
}
