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
  direct = false,
}: {
  techniqueId: string;
  kind: "video" | "image";
  label: string;
  accept: string;
  maxMb: number;
  extra?: Record<string, string>;
  direct?: boolean;
}) {
  const router = useRouter();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function send(file: File) {
    if (file.size > maxMb * 1024 * 1024) {
      setError(`That file is over the ${maxMb} MB limit.`);
      return;
    }
    setError("");
    setProgress(0);
    if (direct) {
      try {
        const { upload } = await import("@vercel/blob/client");
        const safe = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^\.+/, "").slice(0, 80) || "upload";
        const folder = kind === "video" ? "videos" : "images";
        const blob = await upload(`${folder}/${techniqueId}/${safe}`, file, {
          access: "private",
          handleUploadUrl: "/api/blob-upload",
          multipart: file.size > 5 * 1024 * 1024,
          clientPayload: JSON.stringify({ techniqueId, kind, filename: file.name, ...extra }),
          onUploadProgress: (event) => setProgress(Math.round(event.percentage)),
        });
        const response = await fetch("/api/upload/complete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            pathname: blob.pathname,
            techniqueId,
            kind,
            filename: file.name,
            ...extra,
          }),
        });
        const body = await response.json().catch(() => ({})) as { error?: string };
        setProgress(null);
        if (!response.ok) {
          setError(body.error || "The upload was rejected.");
          return;
        }
        router.refresh();
      } catch (uploadError) {
        setProgress(null);
        const message = uploadError instanceof Error ? uploadError.message : "";
        setError(message.includes("client token")
          ? "The upload did not start. Sign in again, and keep the file under the size limit."
          : message || "The upload failed before it finished. You can try again.");
      }
      return;
    }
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
