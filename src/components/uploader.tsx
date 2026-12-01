"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { captureFileFrame, uploadVideoStill } from "@/lib/video-still";

export function Uploader({
  techniqueId,
  kind,
  label,
  accept,
  maxMb,
  extra,
  direct = false,
  captureStill = false,
}: {
  techniqueId: string;
  kind: "video" | "image";
  label: string;
  accept: string;
  maxMb: number;
  extra?: Record<string, string>;
  /** "blob" (or true) sends files straight to Vercel Blob, "s3" straight to the S3/R2 bucket. */
  direct?: boolean | "blob" | "s3";
  captureStill?: boolean;
}) {
  const router = useRouter();
  const [progress, setProgress] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  async function takeStill(file: File) {
    if (kind !== "video" || !captureStill) return;
    setStatus("Taking a still from the video…");
    try {
      const blob = await captureFileFrame(file);
      await uploadVideoStill({
        techniqueId,
        blob,
        alt: extra?.title || extra?.alt || file.name,
        coverMode: "if-empty",
      });
    } catch (stillError) {
      setError(stillError instanceof Error ? stillError.message : "The video is saved. Choose a still from the video below.");
    } finally {
      setStatus("");
    }
  }

  async function send(file: File) {
    if (file.size > maxMb * 1024 * 1024) {
      setError(`That file is over the ${maxMb} MB limit.`);
      return;
    }
    setError("");
    setProgress(0);
    if (direct === "s3") {
      try {
        await sendToBucket(file);
        setProgress(null);
        if (kind === "video") await takeStill(file);
        router.refresh();
      } catch (uploadError) {
        setProgress(null);
        setError(uploadError instanceof Error && uploadError.message ? uploadError.message : "The upload failed before it finished. You can try again.");
      }
      return;
    }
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
        if (kind === "video") await takeStill(file);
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
        void takeStill(file).finally(() => router.refresh());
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

  async function sendToBucket(file: File) {
    const contentType = file.type || (kind === "video" ? (/\.webm$/i.test(file.name) ? "video/webm" : "video/mp4") : "image/jpeg");
    const start = await fetch("/api/s3-upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ techniqueId, kind, filename: file.name, contentType, size: file.size }),
    });
    const signed = await start.json().catch(() => ({})) as { key?: string; url?: string; headers?: Record<string, string>; error?: string };
    if (!start.ok || !signed.url || !signed.key) throw new Error(signed.error || "The upload did not start.");
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", signed.url!);
      for (const [name, value] of Object.entries(signed.headers || {})) xhr.setRequestHeader(name, value);
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onerror = () => reject(new Error("The upload failed before it finished. Check the storage CORS settings, then try again."));
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error("Storage refused the upload. You can try again.")));
      xhr.send(file);
    });
    const response = await fetch("/api/upload/complete", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pathname: signed.key, provider: "s3", techniqueId, kind, filename: file.name, ...extra }),
    });
    const body = await response.json().catch(() => ({})) as { error?: string };
    if (!response.ok) throw new Error(body.error || "The upload was rejected.");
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
      {status ? <span className="meta">{status}</span> : null}
      {error ? <span className="form-error">{error}</span> : null}
    </label>
  );
}
