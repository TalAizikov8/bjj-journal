"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { updateSystemAction } from "@/lib/actions/admin";

export function SystemEditorForm({
  systemId,
  name,
  description,
  parentId,
  parents,
}: {
  systemId: string;
  name: string;
  description: string;
  parentId: string | null;
  parents: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const knownParent = !parentId || parents.some((parent) => parent.id === parentId);

  return (
    <form
      className="form-grid"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        setError("");
        startTransition(async () => {
          const result = await updateSystemAction(formData);
          if (!result.ok) {
            setError(result.error || "Could not save this system.");
            return;
          }
          router.refresh();
        });
      }}
    >
      <input type="hidden" name="id" value={systemId} />
      <input className="input" name="name" defaultValue={name} aria-label="System name" required />
      <input className="input" name="description" defaultValue={description} aria-label="System description" />
      <label className="field">
        <span>Sits inside</span>
        <select className="select" name="parentId" defaultValue={parentId || ""} aria-label={`Where ${name} sits`}>
          <option value="">Top level</option>
          {parentId && !knownParent ? <option value={parentId}>Current place</option> : null}
          {parents.map((parent) => (
            <option key={parent.id} value={parent.id}>{parent.name}</option>
          ))}
        </select>
        <span className="help">This is the system above this one. The cards below are the systems inside it.</span>
      </label>
      <button className="btn btn-small" disabled={pending} type="submit">{pending ? "Saving…" : "Save system"}</button>
      {error ? <p className="form-error">{error}</p> : null}
    </form>
  );
}
