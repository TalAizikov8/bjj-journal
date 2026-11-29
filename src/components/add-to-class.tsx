"use client";

import { useState, useTransition } from "react";
import { addToClassAction } from "@/lib/actions/content";

export function AddToClass({ techniqueId, classes }: { techniqueId: string; classes: { id: string; title: string; classDate: string }[] }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  if (!classes.length) return null;
  return (
    <div>
      <button className="btn btn-small" type="button" onClick={() => setOpen((value) => !value)}>Add to class</button>
      {open ? (
        <div className="card stack" style={{ marginTop: 8 }}>
          {classes.slice(0, 8).map((item) => (
            <button key={item.id} className="btn btn-ghost btn-small" type="button" disabled={pending} onClick={() => startTransition(async () => {
              const result = await addToClassAction(item.id, [techniqueId]);
              setMessage(result.message || result.error || "");
            })}>
              {item.classDate} · {item.title}
            </button>
          ))}
          {message ? <p className="meta">{message}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
