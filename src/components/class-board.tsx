"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { classNotesAction, removeFromClassAction, reorderClassAction } from "@/lib/actions/content";

type Item = {
  techniqueId: string;
  name: string;
  slug: string | null;
  summary: string;
  notes: string;
  systemName: string | null;
  categoryName: string | null;
  giStatus: string;
  hidden: boolean;
};

export function ClassBoard({ classId, items, canEdit }: { classId: string; items: Item[]; canEdit: boolean }) {
  const [list, setList] = useState(items);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  function move(index: number, direction: -1 | 1) {
    const next = [...list];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setList(next);
  }

  return (
    <div className="stack">
      {list.map((item, index) => (
        <article key={item.techniqueId} className="card">
          <div className="spread">
            <div>
              <div className="meta">{index + 1}. {item.systemName}{item.categoryName ? ` · ${item.categoryName}` : ""} · {item.giStatus}</div>
              {item.slug ? <h3><Link href={`/techniques/${item.slug}`}>{item.name}</Link></h3> : <h3>{item.name}</h3>}
            </div>
            {canEdit ? (
              <div className="row">
                <button className="btn btn-ghost btn-small" type="button" onClick={() => move(index, -1)} aria-label={`Move ${item.name} up`}>Up</button>
                <button className="btn btn-ghost btn-small" type="button" onClick={() => move(index, 1)} aria-label={`Move ${item.name} down`}>Down</button>
                <button className="btn btn-ghost btn-small" type="button" onClick={() => startTransition(async () => {
                  const result = await removeFromClassAction(classId, item.techniqueId);
                  setMessage(result.message || result.error || "");
                  if (result.ok) setList((current) => current.filter((row) => row.techniqueId !== item.techniqueId));
                })}>Remove from class</button>
              </div>
            ) : null}
          </div>
          {!item.hidden ? <p>{item.summary}</p> : <p className="meta">{item.summary}</p>}
          {canEdit ? (
            <label className="field">
              <span>Note for this class</span>
              <textarea className="textarea" defaultValue={item.notes} onBlur={(event) => {
                if (event.target.value === item.notes) return;
                void classNotesAction(classId, item.techniqueId, event.target.value);
              }} />
            </label>
          ) : item.notes ? <p><strong>This class: </strong>{item.notes}</p> : null}
        </article>
      ))}
      {canEdit && list.length > 1 ? (
        <button className="btn" type="button" disabled={pending} onClick={() => startTransition(async () => {
          const result = await reorderClassAction(classId, list.map((item) => item.techniqueId));
          setMessage(result.message || result.error || "");
        })}>Save teaching order</button>
      ) : null}
      {message ? <p className="meta">{message}</p> : null}
    </div>
  );
}
