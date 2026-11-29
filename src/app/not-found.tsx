import Link from "next/link";

export default function NotFound() {
  return (
    <main className="content">
      <div className="kicker">Missing</div>
      <h1>That page is not in the journal.</h1>
      <p className="lead">It may have been archived, or the address changed. The old address of a renamed technique still forwards when we know where it went.</p>
      <Link className="btn btn-primary" href="/dashboard">Back to the dashboard</Link>
    </main>
  );
}
