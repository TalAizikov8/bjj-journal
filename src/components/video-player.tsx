"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { formatClock } from "@/lib/format";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const SPEED_KEY = "bjj-playback-speed";
const players = new Set<HTMLVideoElement>();
const speedListeners = new Set<() => void>();
let playbackSpeed = 1;
let speedLoaded = false;

function currentSpeed() {
  if (!speedLoaded && typeof window !== "undefined") {
    const value = Number(localStorage.getItem(SPEED_KEY));
    playbackSpeed = SPEEDS.includes(value) ? value : 1;
    speedLoaded = true;
  }
  return playbackSpeed;
}

function subscribeSpeed(listener: () => void) {
  speedListeners.add(listener);
  return () => speedListeners.delete(listener);
}

function chooseSpeed(next: number) {
  if (!SPEEDS.includes(next)) return;
  playbackSpeed = next;
  speedLoaded = true;
  localStorage.setItem(SPEED_KEY, String(next));
  for (const player of players) player.playbackRate = next;
  for (const listener of speedListeners) listener();
}

function pauseOthers(current: HTMLVideoElement) {
  for (const player of players) {
    if (player !== current && !player.paused) player.pause();
  }
}

export function VideoPlayer({
  src,
  title,
  notes,
  autoPlay = false,
  onEnded,
}: {
  src: string;
  title: string;
  notes: { seconds: number; note: string }[];
  autoPlay?: boolean;
  onEnded?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const speed = useSyncExternalStore(subscribeSpeed, currentSpeed, () => 1);
  const [resume, setResume] = useState<number | null>(null);
  const storageKey = `bjj-play:${src}`;
  const endedRef = useRef(onEnded);
  endedRef.current = onEnded;

  useEffect(() => {
    if (autoPlay) {
      setResume(null);
      return;
    }
    const saved = Number(localStorage.getItem(storageKey) || 0);
    if (saved > 5) setResume(saved);
  }, [storageKey, autoPlay]);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const apply = () => {
      video.playbackRate = currentSpeed();
    };
    const startIfNeeded = () => {
      apply();
      if (!autoPlay) return;
      video.currentTime = 0;
      void video.play().catch(() => {});
    };
    players.add(video);
    apply();
    const onPlay = () => {
      pauseOthers(video);
      apply();
    };
    const handleEnded = () => endedRef.current?.();
    video.addEventListener("play", onPlay);
    video.addEventListener("loadedmetadata", startIfNeeded);
    video.addEventListener("ended", handleEnded);
    if (autoPlay && video.readyState >= 1) startIfNeeded();
    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("loadedmetadata", startIfNeeded);
      video.removeEventListener("ended", handleEnded);
      players.delete(video);
    };
  }, [src, autoPlay]);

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
            onChange={(event) => chooseSpeed(Number(event.target.value))}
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
