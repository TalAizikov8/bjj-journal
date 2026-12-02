"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { classNotesAction, removeFromClassAction, reorderClassAction } from "@/lib/actions/content";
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
        <ClassTechnique
          key={item.techniqueId}
          item={item}
          index={index}
          canEdit={canEdit}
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
  onMove,
  onRemove,
  onNotes,
}: {
  item: Item;
  index: number;
  canEdit: boolean;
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
        {item.slug ? <h3><Link href={`/techniques/${item.slug}`}>{item.name}</Link></h3> : <h3>{item.name}</h3>}
        {!item.hidden ? <p>{item.summary}</p> : <p className="meta">{item.summary}</p>}
        {canEdit ? (
          <label className="field">
            <span>Note for this class</span>
            <textarea className="textarea" defaultValue={item.notes} onBlur={(event) => {
              if (event.target.value === item.notes) return;
              onNotes(event.target.value);
            }} />
          </label>
        ) : item.notes ? <p><strong>This class: </strong>{item.notes}</p> : null}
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
