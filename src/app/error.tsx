"use client";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <main className="content stack">
      <div className="kicker">Something failed</div>
      <h1>The page could not be shown.</h1>
      <p className="lead">{error.message || "Try again. If this keeps happening, the note was not changed."}</p>
      <button className="btn btn-primary" type="button" onClick={reset}>Try again</button>
    </main>
  );
}
