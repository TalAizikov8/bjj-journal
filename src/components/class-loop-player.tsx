"use client";

import { useEffect, useState } from "react";
import { VideoPlayer } from "./video-player";

export type ClassLoopClip = {
  techniqueId: string;
  name: string;
  videoId: string;
  videoTitle: string;
};

const TITLE_MS = 1400;

export function ClassLoopPlayer({ clips }: { clips: ClassLoopClip[] }) {
  const [active, setActive] = useState(false);
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<"title" | "video">("title");

  useEffect(() => {
    if (!active || phase !== "title") return;
    const timer = window.setTimeout(() => setPhase("video"), TITLE_MS);
    return () => window.clearTimeout(timer);
  }, [active, phase, index]);

  if (clips.length === 0) return null;

  const clip = clips[index] ?? clips[0];
  const label = `${index + 1} of ${clips.length}`;

  function start() {
    setIndex(0);
    setPhase("title");
    setActive(true);
  }

  function stop() {
    setActive(false);
    setPhase("title");
    setIndex(0);
  }

  function step(delta: number) {
    setIndex((current) => {
      const next = (current + delta + clips.length) % clips.length;
      return next;
    });
    setPhase("title");
    setActive(true);
  }

  function advance() {
    setIndex((current) => (current + 1) % clips.length);
    setPhase("title");
  }

  return (
    <section className="stack class-loop">
      <div className="spread">
        <div>
          <div className="kicker">Class loop</div>
          <p className="meta">Play every ready video in teaching order, then start again.</p>
        </div>
        {active ? (
          <div className="row">
            <button className="btn btn-small" type="button" onClick={() => step(-1)}>Previous</button>
            <button className="btn btn-small" type="button" onClick={() => step(1)}>Next</button>
            <button className="btn btn-small" type="button" onClick={stop}>Stop loop</button>
          </div>
        ) : (
          <button className="btn btn-primary btn-small" type="button" onClick={start}>
            Watch all
          </button>
        )}
      </div>
      {active ? (
        <div className="stack class-loop-stage">
          {phase === "title" ? (
            <div className="class-loop-title" aria-live="polite">
              <div className="kicker">{label}</div>
              <p>{clip.name}</p>
            </div>
          ) : (
            <>
              <div className="spread">
                <h2 className="class-loop-name">{clip.name}</h2>
                <span className="meta">{label}</span>
              </div>
              <VideoPlayer
                key={clip.videoId}
                src={`/api/media/videos/${clip.videoId}`}
                title={clip.videoTitle || clip.name}
                notes={[]}
                autoPlay
                onEnded={advance}
              />
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}
