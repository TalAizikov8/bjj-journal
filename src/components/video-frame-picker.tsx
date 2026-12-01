"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatClock } from "@/lib/format";
import { captureCurrentFrame, captureUrlFrame, defaultStillTime, uploadVideoStill } from "@/lib/video-still";

const autoStillStarted = new Set<string>();

export function VideoFramePicker({
  src,
  techniqueId,
  alt,
  autoGrab = false,
}: {
  src: string;
  techniqueId: string;
  alt: string;
  autoGrab?: boolean;
}) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!autoGrab || autoStillStarted.has(techniqueId)) return;
    autoStillStarted.add(techniqueId);
    let active = true;
    setStatus("Taking a still from the video…");
    captureUrlFrame(src)
      .then((blob) => uploadVideoStill({ techniqueId, blob, alt, coverMode: "if-empty" }))
      .then(() => {
        router.refresh();
      })
      .catch(() => {
        if (active) setError("A still was not taken automatically. Move through the video and use this frame.");
      })
      .finally(() => {
        autoStillStarted.delete(techniqueId);
        if (active) setStatus("");
      });
    return () => {
      active = false;
    };
  }, [alt, autoGrab, router, src, techniqueId]);

  async function saveFrame() {
    const video = videoRef.current;
    if (!video) return;
    setBusy(true);
    setError("");
    setStatus("Saving this frame…");
    try {
      const blob = await captureCurrentFrame(video);
      await uploadVideoStill({ techniqueId, blob, alt, coverMode: "always" });
      router.refresh();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "The still could not be saved.");
    } finally {
      setBusy(false);
      setStatus("");
    }
  }

  return (
    <div className="stack">
      <video
        ref={videoRef}
        // Media in an S3/R2 bucket is cross-origin after the redirect. Asking for CORS keeps
        // the canvas readable so a frame can be saved as the still.
        crossOrigin="anonymous"
        src={src}
        controls
        playsInline
        preload="auto"
        aria-label={alt}
        onLoadedMetadata={(event) => {
          const nextDuration = event.currentTarget.duration;
          const safeDuration = Number.isFinite(nextDuration) ? nextDuration : 0;
          const start = defaultStillTime(safeDuration);
          setDuration(safeDuration);
          setTime(start);
          if (start > 0) event.currentTarget.currentTime = start;
        }}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime || 0)}
      />
      <label className="field">
        <span>Still frame at {formatClock(time)}</span>
        <input
          className="still-range"
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(time, duration || 0)}
          aria-label="Choose a still from the video"
          disabled={!duration || busy}
          onChange={(event) => {
            const next = Number(event.target.value);
            setTime(next);
            if (videoRef.current) videoRef.current.currentTime = next;
          }}
        />
      </label>
      <div className="row">
        <button className="btn btn-small" type="button" disabled={busy} onClick={() => void saveFrame()}>
          {busy ? "Saving still…" : "Use this frame as the still"}
        </button>
        {status ? <span className="meta">{status}</span> : null}
      </div>
      {error ? <span className="form-error">{error}</span> : null}
    </div>
  );
}
