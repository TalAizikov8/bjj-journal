const STILL_MESSAGE = "Could not read a frame from that video.";

export function defaultStillTime(duration: number) {
  if (!Number.isFinite(duration) || duration <= 0) return 0.5;
  if (duration < 0.4) return 0;
  return Math.min(1, Math.max(0.1, duration * 0.12));
}

function clampTime(time: number, duration: number) {
  if (!Number.isFinite(time) || time < 0) return 0;
  if (!Number.isFinite(duration) || duration <= 0) return time;
  return Math.min(time, Math.max(duration - 0.05, 0));
}

function mountVideo(src: string) {
  const video = document.createElement("video");
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.preload = "auto";
  // Bucket-hosted videos are cross-origin after the redirect; CORS keeps the canvas readable.
  if (!src.startsWith("blob:")) video.crossOrigin = "anonymous";
  video.src = src;
  video.style.cssText = "position:fixed;left:-2400px;top:0;width:640px;height:360px;opacity:0.01;pointer-events:none";
  document.body.appendChild(video);
  return video;
}

function releaseVideo(video: HTMLVideoElement, revoke?: string) {
  video.pause();
  video.removeAttribute("src");
  video.load();
  video.remove();
  if (revoke) URL.revokeObjectURL(revoke);
}

function waitForData(video: HTMLVideoElement) {
  if (video.readyState >= 2 && video.videoWidth > 0) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => finish(new Error(STILL_MESSAGE)), 12000);
    const finish = (error?: Error) => {
      window.clearTimeout(timer);
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("error", onError);
      if (error) reject(error);
      else resolve();
    };
    const onReady = () => finish();
    const onError = () => finish(new Error(STILL_MESSAGE));
    video.addEventListener("loadeddata", onReady);
    video.addEventListener("error", onError);
  });
}

function seekTo(video: HTMLVideoElement, time: number) {
  const target = clampTime(time, video.duration);
  if (video.readyState >= 2 && !video.seeking && Math.abs(video.currentTime - target) < 0.05) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => finish(new Error(STILL_MESSAGE)), 8000);
    const finish = (error?: Error) => {
      window.clearTimeout(timer);
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
      if (error) reject(error);
      else resolve();
    };
    const onSeeked = () => finish();
    const onError = () => finish(new Error(STILL_MESSAGE));
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    try {
      video.currentTime = target;
    } catch (error) {
      finish(error instanceof Error ? error : new Error(STILL_MESSAGE));
    }
  });
}

function nextPaint(video: HTMLVideoElement) {
  return new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(done, 400);
    if (typeof video.requestVideoFrameCallback === "function") {
      video.requestVideoFrameCallback(() => done());
      return;
    }
    requestAnimationFrame(() => done());
  });
}

function paintFrame(video: HTMLVideoElement) {
  const srcW = video.videoWidth;
  const srcH = video.videoHeight;
  if (!srcW || !srcH) throw new Error(STILL_MESSAGE);
  const scale = Math.min(1, 1280 / srcW);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(2, Math.round(srcW * scale));
  canvas.height = Math.max(2, Math.round(srcH * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error(STILL_MESSAGE);
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  let blank = false;
  try {
    const mid = ctx.getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
    const corner = ctx.getImageData(Math.min(8, canvas.width - 1), Math.min(8, canvas.height - 1), 1, 1).data;
    const average = (mid[0] + mid[1] + mid[2] + corner[0] + corner[1] + corner[2]) / 6;
    blank = average < 8;
  } catch {
    throw new Error(STILL_MESSAGE);
  }
  return { canvas, blank };
}

function canvasToJpeg(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob || blob.size < 100) reject(new Error(STILL_MESSAGE));
      else resolve(blob);
    }, "image/jpeg", 0.86);
  });
}

async function frameAt(video: HTMLVideoElement, atSeconds: number | undefined, allowRetry: boolean) {
  await waitForData(video);
  const time = atSeconds == null ? defaultStillTime(video.duration) : clampTime(atSeconds, video.duration);
  await seekTo(video, time);
  await nextPaint(video);
  let painted = paintFrame(video);
  if (painted.blank && allowRetry) {
    const duration = video.duration;
    const retry = Number.isFinite(duration) && duration > 1 ? Math.min(duration * 0.45, duration - 0.05) : 1;
    if (Math.abs(retry - time) > 0.2) {
      await seekTo(video, retry);
      await nextPaint(video);
      painted = paintFrame(video);
    }
  }
  return canvasToJpeg(painted.canvas);
}

export async function captureFileFrame(file: File) {
  const url = URL.createObjectURL(file);
  const video = mountVideo(url);
  try {
    return await frameAt(video, undefined, true);
  } finally {
    releaseVideo(video, url);
  }
}

export async function captureUrlFrame(src: string) {
  const video = mountVideo(src);
  try {
    return await frameAt(video, undefined, true);
  } finally {
    releaseVideo(video);
  }
}

export async function captureCurrentFrame(video: HTMLVideoElement) {
  return frameAt(video, video.currentTime || 0, false);
}

export async function uploadVideoStill(input: {
  techniqueId: string;
  blob: Blob;
  alt: string;
  coverMode: "always" | "if-empty";
}) {
  const data = new FormData();
  data.set("file", new File([input.blob], "still.jpg", { type: "image/jpeg" }));
  data.set("kind", "image");
  data.set("techniqueId", input.techniqueId);
  data.set("alt", input.alt.slice(0, 180) || "Still from the video");
  data.set("videoStill", "1");
  data.set("coverMode", input.coverMode);
  const response = await fetch("/api/upload", { method: "POST", body: data });
  const body = await response.json().catch(() => ({})) as { error?: string };
  if (!response.ok) throw new Error(body.error || "The still could not be saved.");
}
