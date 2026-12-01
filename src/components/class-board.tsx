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
  hidden: boolean;
  videos: Clip[];
};

export function ClassBoard({ classId, items, canEdit }: { classId: string; items: Item[]; canEdit: boolean }) {
  const [list, setList] = useState(items);
  const [message, setMessage] = useState("");
  const [watching, setWatching] = useState("");
  const [clipId, setClipId] = useState("");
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
              <div className="meta">{index + 1}. {item.systemName || "Unfiled"} · {item.giStatus}</div>
              {item.slug ? <h3><Link href={`/techniques/${item.slug}`}>{item.name}</Link></h3> : <h3>{item.name}</h3>}
            </div>
            <div className="row">
              {item.videos.length ? (
                <button
                  className="btn btn-small"
                  type="button"
                  onClick={() => {
                    setWatching((current) => current === item.techniqueId ? "" : item.techniqueId);
                    setClipId(item.videos[0]?.id || "");
                  }}
                >
                  {watching === item.techniqueId ? "Hide video" : item.videos.length > 1 ? `Watch ${item.videos.length} videos` : "Watch video"}
                </button>
              ) : null}
              {canEdit ? (
                <>
                <button className="btn btn-ghost btn-small" type="button" onClick={() => move(index, -1)} aria-label={`Move ${item.name} up`}>Up</button>
                <button className="btn btn-ghost btn-small" type="button" onClick={() => move(index, 1)} aria-label={`Move ${item.name} down`}>Down</button>
                <button className="btn btn-ghost btn-small" type="button" onClick={() => startTransition(async () => {
                  const result = await removeFromClassAction(classId, item.techniqueId);
                  setMessage(result.message || result.error || "");
                  if (result.ok) setList((current) => current.filter((row) => row.techniqueId !== item.techniqueId));
                })}>Remove from class</button>
                </>
              ) : null}
            </div>
          </div>
          {watching === item.techniqueId && item.videos.length ? (
            <div className="stack" style={{ marginTop: 12 }}>
              {item.videos.length > 1 ? (
                <div className="row">
                  {item.videos.map((video) => (
                    <button key={video.id} className={video.id === clipId ? "chip chip-gold" : "chip"} type="button" onClick={() => setClipId(video.id)}>
                      {video.title}
                    </button>
                  ))}
                </div>
              ) : null}
              <VideoPlayer
                src={`/api/media/videos/${(item.videos.find((video) => video.id === clipId) || item.videos[0]).id}`}
                title={(item.videos.find((video) => video.id === clipId) || item.videos[0]).title}
                notes={(item.videos.find((video) => video.id === clipId) || item.videos[0]).notes}
              />
            </div>
          ) : null}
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
