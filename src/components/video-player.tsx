"use client";

import { useEffect, useRef, useState } from "react";
import { formatClock } from "@/lib/format";

const players = new Set<HTMLVideoElement>();

function pauseOthers(current: HTMLVideoElement) {
  for (const player of players) {
    if (player !== current && !player.paused) player.pause();
  }
}

export function VideoPlayer({
  src,
  title,
  notes,
}: {
  src: string;
  title: string;
  notes: { seconds: number; note: string }[];
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [speed, setSpeed] = useState(1);
  const [resume, setResume] = useState<number | null>(null);
  const storageKey = `bjj-play:${src}`;

  useEffect(() => {
    const saved = Number(localStorage.getItem(storageKey) || 0);
    if (saved > 5) setResume(saved);
  }, [storageKey]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    players.add(video);
    const onPlay = () => pauseOthers(video);
    video.addEventListener("play", onPlay);
    return () => {
      video.removeEventListener("play", onPlay);
      players.delete(video);
    };
  }, []);

  function remember() {
    const video = ref.current;
    if (!video || !Number.isFinite(video.currentTime)) return;
    if (video.duration && video.currentTime > video.duration - 3) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, String(Math.floor(video.currentTime)));
  }

  return (
    <div className="player">
      <video
        ref={ref}
        src={src}
        controls
        playsInline
        preload="metadata"
        aria-label={title}
        onPause={remember}
        onTimeUpdate={() => {
          const video = ref.current;
          if (video && Math.floor(video.currentTime) % 5 === 0) remember();
        }}
      />
      <div className="player-bar">
        <label>
          Speed
          <select
            value={speed}
            aria-label="Playback speed"
            onChange={(event) => {
              const next = Number(event.target.value);
              setSpeed(next);
              if (ref.current) ref.current.playbackRate = next;
            }}
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3].map((value) => (
              <option key={value} value={value}>{value}×</option>
            ))}
          </select>
        </label>
        {resume ? (
          <button
            className="btn btn-small"
            type="button"
            onClick={() => {
              if (ref.current) ref.current.currentTime = resume;
              setResume(null);
            }}
          >
            Resume at {formatClock(resume)}
          </button>
        ) : null}
      </div>
      {notes.length ? (
        <div className="stack" style={{ padding: 12 }}>
          {notes.map((note) => (
            <button
              key={`${note.seconds}-${note.note}`}
              className="btn btn-ghost btn-small"
              type="button"
              onClick={() => {
                if (ref.current) {
                  ref.current.currentTime = note.seconds;
                  void ref.current.play();
                }
              }}
            >
              {formatClock(note.seconds)} — {note.note}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
