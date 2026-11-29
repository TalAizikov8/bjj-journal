"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function Uploader({
  techniqueId,
  kind,
  label,
  accept,
  maxMb,
  extra,
}: {
  techniqueId: string;
  kind: "video" | "image";
  label: string;
  accept: string;
  maxMb: number;
  extra?: Record<string, string>;
}) {
  const router = useRouter();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  function send(file: File) {
    if (file.size > maxMb * 1024 * 1024) {
      setError(`That file is over the ${maxMb} MB limit.`);
      return;
    }
    setError("");
    setProgress(0);
    const data = new FormData();
    data.set("file", file);
    data.set("kind", kind);
    data.set("techniqueId", techniqueId);
    for (const [key, value] of Object.entries(extra || {})) data.set(key, value);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onerror = () => {
      setProgress(null);
      setError("The upload failed before it finished. You can try again.");
    };
    xhr.onload = () => {
      setProgress(null);
      if (xhr.status >= 200 && xhr.status < 300) {
        router.refresh();
        return;
      }
      try {
        const body = JSON.parse(xhr.responseText) as { error?: string };
        setError(body.error || "The upload was rejected.");
      } catch {
        setError("The upload was rejected.");
      }
    };
    xhr.send(data);
  }

  return (
    <label className="field">
      <span>{label}</span>
      <input
        className="input"
        type="file"
        accept={accept}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) send(file);
        }}
      />
      {progress !== null ? <progress value={progress} max={100} aria-label="Upload progress">{progress}%</progress> : null}
      {error ? <span className="form-error">{error}</span> : null}
    </label>
  );
}
