"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveSeriesOrderAction } from "@/lib/actions/admin";
import type { SeriesTechnique } from "@/lib/services/taxonomy";

export function SeriesOrderEditor({ systemId, systemName, items }: { systemId: string; systemName: string; items: SeriesTechnique[] }) {
  const router = useRouter();
  const [order, setOrder] = useState(items);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();
  const unnumbered = items.filter((item) => item.position == null).length;

  function move(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
    setSaved(false);
  }

  return (
    <section className="card stack" id="series-order">
      <div className="kicker">Order in {systemName}</div>
      <p className="help">
        The techniques filed directly in this system, in the order the series page lists them. Move them, then save to number them 1, 2, 3.
        {unnumbered ? ` ${unnumbered} ${unnumbered === 1 ? "has" : "have"} no number yet and ${unnumbered === 1 ? "sits" : "sit"} after the numbered ones.` : ""}
      </p>
      <ol className="series-list">
        {order.map((item, index) => (
          <li key={item.id}>
            <span className="series-num">{index + 1}.</span>
            <a className="series-name" href={`/techniques/${item.slug}`}>{item.name}</a>
            {item.status === "draft" ? <span className="chip">Draft</span> : null}
            {item.isPrimary ? null : <span className="meta">also filed</span>}
            <button className="btn btn-ghost btn-small" type="button" disabled={index === 0 || pending} onClick={() => move(index, -1)} aria-label={`Move ${item.name} up`}>↑</button>
            <button className="btn btn-ghost btn-small" type="button" disabled={index === order.length - 1 || pending} onClick={() => move(index, 1)} aria-label={`Move ${item.name} down`}>↓</button>
          </li>
        ))}
      </ol>
      <div className="row">
        <button
          className="btn btn-small btn-primary"
          type="button"
          disabled={pending}
          onClick={() => {
            setError("");
            startTransition(async () => {
              const result = await saveSeriesOrderAction(systemId, order.map((item) => item.id));
              if (!result.ok) {
                setError(result.error || "Could not save the order.");
                return;
              }
              setSaved(true);
              router.refresh();
            });
          }}
        >
          {pending ? "Saving…" : "Save order"}
        </button>
        {saved ? <span className="meta">Order saved.</span> : null}
      </div>
      {error ? <p className="form-error">{error}</p> : null}
    </section>
  );
}
