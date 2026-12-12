"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { classNotesAction, removeFromClassAction, reorderClassAction } from "@/lib/actions/content";
import { parseClassNote } from "@/lib/class-note";
import { VideoPlayer } from "./video-player";

type Clip = { id: string; title: string; notes: { seconds: number; note: string }[] };

type Item = {
  techniqueId: string;
  name: string;
  slug: string | null;
  summary: string;
  notes: string;
  systemName: string | null;
  giStatus: string;
  concept: boolean;
  hidden: boolean;
  videos: Clip[];
};

const HOLD_MS = 380;

export function ClassBoard({ classId, items, canEdit }: { classId: string; items: Item[]; canEdit: boolean }) {
  const [list, setList] = useState(items);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const [reordering, setReordering] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const listRef = useRef(list);
  const orderRef = useRef<HTMLDivElement>(null);
  const dragId = useRef<string | null>(null);
  const startOrder = useRef<string[]>([]);
  const suppressClick = useRef(false);
  const grabY = useRef(0);
  const aligned = useRef(false);
  listRef.current = list;

  function place(clientY: number) {
    if (!aligned.current) return;
    const id = dragId.current;
    const techniques = listRef.current;
    const root = orderRef.current;
    if (!id || !root) return;
    const from = techniques.findIndex((item) => item.techniqueId === id);
    if (from < 0) return;
    const rows = [...root.querySelectorAll<HTMLElement>("[data-tech-id]")];
    let to = from;
    rows.forEach((row, index) => {
      if (index === from) return;
      const box = row.getBoundingClientRect();
      const mid = box.top + box.height / 2;
      if (index > from && clientY > mid) to = index;
      if (index < from && clientY < mid) to = Math.min(to, index);
    });
    if (to === from) return;
    const next = [...techniques];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    listRef.current = next;
    setList(next);
  }

  const placeRef = useRef(place);
  placeRef.current = place;
  const saveOrder = useRef<(ids: string[]) => void>(() => {});
  saveOrder.current = (ids) => {
    startTransition(async () => {
      const result = await reorderClassAction(classId, ids);
      setMessage(result.message || result.error || "");
    });
  };

  useLayoutEffect(() => {
    if (!reordering) {
      aligned.current = false;
      return;
    }
    const root = orderRef.current;
    const id = dragId.current;
    if (!root || !id) return;
    const row = root.querySelector<HTMLElement>(`[data-tech-id="${CSS.escape(id)}"]`);
    const zoom = root.parentElement;
    if (!row || !zoom) return;
    const box = row.getBoundingClientRect();
    zoom.style.marginTop = `${grabY.current - (box.top + box.height / 2)}px`;
    aligned.current = true;
  }, [reordering]);

  useEffect(() => {
    function onMove(event: PointerEvent) {
      if (!dragId.current) return;
      event.preventDefault();
      placeRef.current(event.clientY);
    }
    function onUp() {
      if (!dragId.current) return;
      const next = listRef.current.map((item) => item.techniqueId);
      const changed = next.join("\n") !== startOrder.current.join("\n");
      dragId.current = null;
      setDraggingId(null);
      setReordering(false);
      if (changed) saveOrder.current(next);
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 400);
    }
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  function beginHold(event: React.PointerEvent, id: string) {
    if (!canEdit || listRef.current.length < 2 || event.button !== 0) return;
    const pointerId = event.pointerId;
    const originX = event.clientX;
    const originY = event.clientY;
    const timer = window.setTimeout(() => {
      window.removeEventListener("pointermove", slop);
      suppressClick.current = true;
      grabY.current = originY;
      aligned.current = false;
      startOrder.current = listRef.current.map((item) => item.techniqueId);
      dragId.current = id;
      setDraggingId(id);
      setReordering(true);
    }, HOLD_MS);
    function slop(move: PointerEvent) {
      if (move.pointerId !== pointerId) return;
      if (Math.hypot(move.clientX - originX, move.clientY - originY) > 8) finish();
    }
    function finish(up?: PointerEvent) {
      if (up && up.pointerId !== pointerId) return;
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", slop);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    }
    window.addEventListener("pointermove", slop);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  function guardClick(event: React.MouseEvent) {
    if (!suppressClick.current) return;
    event.preventDefault();
    suppressClick.current = false;
  }

  function move(index: number, direction: -1 | 1) {
    const next = [...list];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setList(next);
  }

  const titles = (
    <div className="reorder-screen" role="dialog" aria-label="Reorder techniques">
      <div className="reorder-zoom">
        <p className="help">Drag the title. Release to save this order.</p>
        <div className="reorder-list" ref={orderRef}>
          {list.map((item, index) => (
            <div key={item.techniqueId} className={draggingId === item.techniqueId ? "reorder-row dragging" : "reorder-row"} data-tech-id={item.techniqueId}>
              <span className="reorder-index">{index + 1}</span>
              <strong>{item.name}</strong>
              <span className="reorder-grip" aria-hidden="true">
                <svg viewBox="0 0 20 20" width="18" height="18"><path d="M5 6h10M5 10h10M5 14h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="stack">
      {canEdit && list.length > 1 ? <p className="help">Hold a title to reorder.</p> : null}
      {reordering ? titles : null}
      {list.map((item, index) => (
        <ClassTechnique
          key={item.techniqueId}
          item={item}
          index={index}
          canEdit={canEdit}
          hold={canEdit && list.length > 1}
          onHold={beginHold}
          onTitleClick={guardClick}
          onMove={move}
          onRemove={() => startTransition(async () => {
            const result = await removeFromClassAction(classId, item.techniqueId);
            setMessage(result.message || result.error || "");
            if (result.ok) setList((current) => current.filter((row) => row.techniqueId !== item.techniqueId));
          })}
          onNotes={(notes) => { void classNotesAction(classId, item.techniqueId, notes); }}
        />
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

function ClassTechnique({
  item,
  index,
  canEdit,
  hold,
  onHold,
  onTitleClick,
  onMove,
  onRemove,
  onNotes,
}: {
  item: Item;
  index: number;
  canEdit: boolean;
  hold: boolean;
  onHold: (event: React.PointerEvent, id: string) => void;
  onTitleClick: (event: React.MouseEvent) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: () => void;
  onNotes: (notes: string) => void;
}) {
  const [clipId, setClipId] = useState(item.videos[0]?.id || "");
  const clip = item.videos.find((video) => video.id === clipId) || item.videos[0];
  return (
    <article className="card class-tech">
      <div className="stack">
        <div className="meta">{index + 1}. {item.systemName || "Unfiled"} · {item.giStatus}{item.concept ? " · Concept" : ""}</div>
        <h3
          className={hold ? "hold-title" : undefined}
          onPointerDown={hold ? (event) => onHold(event, item.techniqueId) : undefined}
          onContextMenu={hold ? (event) => event.preventDefault() : undefined}
        >
          {item.slug ? <Link href={`/techniques/${item.slug}`} draggable={false} onClick={onTitleClick}>{item.name}</Link> : item.name}
        </h3>
        {!item.hidden ? <p>{item.summary}</p> : <p className="meta">{item.summary}</p>}
        {canEdit ? (
          <label className="field">
            <span>Note for this class</span>
            <textarea className="textarea" defaultValue={item.notes} onBlur={(event) => {
              if (event.target.value === item.notes) return;
              onNotes(event.target.value);
            }} />
          </label>
        ) : item.notes ? <ClassNoteView notes={item.notes} /> : null}
        {canEdit ? (
          <div className="row">
            <button className="btn btn-ghost btn-small" type="button" onClick={() => onMove(index, -1)} aria-label={`Move ${item.name} up`}>Up</button>
            <button className="btn btn-ghost btn-small" type="button" onClick={() => onMove(index, 1)} aria-label={`Move ${item.name} down`}>Down</button>
            <button className="btn btn-ghost btn-small" type="button" onClick={onRemove}>Remove from class</button>
          </div>
        ) : null}
      </div>
      <div className="stack">
        {clip ? (
          <>
            {item.videos.length > 1 ? (
              <div className="row">
                {item.videos.map((video) => (
                  <button key={video.id} className={video.id === clip.id ? "chip chip-gold" : "chip"} type="button" onClick={() => setClipId(video.id)}>
                    {video.title}
                  </button>
                ))}
              </div>
            ) : null}
            <VideoPlayer src={`/api/media/videos/${clip.id}`} title={clip.title} notes={clip.notes} />
          </>
        ) : (
          <div className="thumb"><span>No video</span></div>
        )}
      </div>
    </article>
  );
}

function ClassNoteView({ notes }: { notes: string }) {
  const note = parseClassNote(notes);
  if (!note.heading) return <>{note.body.map((line, index) => <p key={index}><strong>{index === 0 ? "This class: " : ""}</strong>{line}</p>)}</>;
  return (
    <div className="stack class-note">
      <div className="kicker">{note.heading}</div>
      {note.lead.map((line, index) => <p key={index}>{line}</p>)}
      {note.points.length ? (
        <>
          <strong>Coaching points</strong>
          <ul>{note.points.map((point, index) => <li key={index}>{point}</li>)}</ul>
        </>
      ) : null}
    </div>
  );
}
