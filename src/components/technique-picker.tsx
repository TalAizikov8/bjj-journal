"use client";

import { useEffect, useState } from "react";
import { quickTechniqueAction } from "@/lib/actions/content";
import type { TechniqueCard } from "@/lib/services/catalogue";
import type { LabeledValue } from "@/lib/types";

export type PickedTechnique = {
  techniqueId: string;
  name: string;
  summary: string;
  systemName: string | null;
  notes: string;
};

type Option = { id: string; name: string; systemId?: string };

export function TechniquePicker({
  open,
  already,
  systems,
  categories,
  tags,
  giOptions,
  techniqueTypes,
  difficulties,
  onClose,
  onApply,
}: {
  open: boolean;
  already: string[];
  systems: Option[];
  categories: Option[];
  tags: Option[];
  giOptions: LabeledValue[];
  techniqueTypes: LabeledValue[];
  difficulties: LabeledValue[];
  onClose: () => void;
  onApply: (items: PickedTechnique[]) => void;
}) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("alpha");
  const [system, setSystem] = useState("");
  const [category, setCategory] = useState("");
  const [gi, setGi] = useState("");
  const [type, setType] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [tag, setTag] = useState("");
  const [items, setItems] = useState<TechniqueCard[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<PickedTechnique[]>([]);
  const [preview, setPreview] = useState<TechniqueCard | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const handle = window.setTimeout(async () => {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      params.set("sort", sort);
      if (system) params.append("system", system);
      if (category) params.append("category", category);
      if (gi) params.append("gi", gi);
      if (type) params.append("type", type);
      if (difficulty) params.append("difficulty", difficulty);
      if (tag) params.append("tag", tag);
      params.set("pageSize", "30");
      const response = await fetch(`/api/catalogue?${params}`);
      if (!response.ok) return;
      const data = await response.json();
      setItems(data.items);
      setTotal(data.total);
    }, 280);
    return () => window.clearTimeout(handle);
  }, [open, q, sort, system, category, gi, type, difficulty, tag]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  function toggle(card: TechniqueCard) {
    if (already.includes(card.id)) return;
    setSelected((current) =>
      current.some((item) => item.techniqueId === card.id)
        ? current.filter((item) => item.techniqueId !== card.id)
        : [...current, { techniqueId: card.id, name: card.name, summary: card.summary, systemName: card.systemName, notes: "" }],
    );
  }

  return (
    <div className="modal-root" role="presentation" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="picker-title" onMouseDown={(event) => event.stopPropagation()}>
        <header>
          <div>
            <div className="kicker">Shared library</div>
            <h2 id="picker-title">Choose techniques</h2>
          </div>
          <button className="btn btn-ghost btn-small" type="button" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="filters" style={{ padding: "12px 18px 0" }}>
          <input className="input" style={{ maxWidth: 280 }} placeholder="Search the library" value={q} onChange={(event) => setQ(event.target.value)} aria-label="Search the library" />
          <select className="select" style={{ maxWidth: 180 }} value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort">
            <option value="alpha">Alphabetical</option>
            <option value="recent">Newest</option>
            <option value="taught">Recently taught</option>
            <option value="oldest_taught">Oldest taught</option>
            <option value="frequent">Most taught</option>
          </select>
          <select className="select" style={{ maxWidth: 180 }} value={system} onChange={(event) => setSystem(event.target.value)} aria-label="System">
            <option value="">All systems</option>
            {systems.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
          <select className="select" style={{ maxWidth: 180 }} value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {categories.filter((item) => !system || item.systemId === system).map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
          <select className="select" style={{ maxWidth: 140 }} value={gi} onChange={(event) => setGi(event.target.value)} aria-label="Gi or no-gi">
            <option value="">Gi / No-Gi</option>
            {giOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <select className="select" style={{ maxWidth: 160 }} value={type} onChange={(event) => setType(event.target.value)} aria-label="Technique type">
            <option value="">Any type</option>
            {techniqueTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <select className="select" style={{ maxWidth: 160 }} value={difficulty} onChange={(event) => setDifficulty(event.target.value)} aria-label="Difficulty">
            <option value="">Any difficulty</option>
            {difficulties.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
          <select className="select" style={{ maxWidth: 150 }} value={tag} onChange={(event) => setTag(event.target.value)} aria-label="Tag">
            <option value="">Any tag</option>
            {tags.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        <div className="picker">
          <div className="picker-results">
            <p className="meta">{total} in the library with these filters</p>
            {items.map((card) => {
              const inClass = already.includes(card.id);
              const on = selected.some((item) => item.techniqueId === card.id);
              return (
                <div key={card.id} className={on ? "pick selected" : "pick"}>
                  <input type="checkbox" checked={on || inClass} disabled={inClass} onChange={() => toggle(card)} aria-label={`Select ${card.name}`} />
                  <button type="button" onClick={() => setPreview(card)} style={{ background: "transparent", border: 0, textAlign: "left", padding: 0 }}>
                    <strong>{card.name}</strong>
                    {inClass ? <span className="chip">In this class</span> : null}
                    <div className="meta">{[card.systemName, card.categoryName].filter(Boolean).join(" · ") || "Unfiled"} · {card.giStatus}</div>
                    <div>{card.summary}</div>
                  </button>
                </div>
              );
            })}
            {items.length === 0 ? <div className="empty">Nothing matches. Clear a filter, or create the technique from here.</div> : null}
            {preview ? (
              <div className="card">
                <div className="kicker">Preview</div>
                <h3>{preview.name}</h3>
                <p>{preview.summary}</p>
                <a href={`/techniques/${preview.slug}`} target="_blank" rel="noreferrer">Open the full page</a>
              </div>
            ) : null}
          </div>
          <aside className="picker-tray">
            <strong>{selected.length} selected</strong>
            {selected.map((item) => (
              <div key={item.techniqueId} className="spread" style={{ marginTop: 8 }}>
                <span>{item.name}</span>
                <button className="btn btn-ghost btn-small" type="button" onClick={() => setSelected((current) => current.filter((row) => row.techniqueId !== item.techniqueId))}>
                  Remove
                </button>
              </div>
            ))}
            {creating ? (
              <QuickCreate
                systems={systems}
                categories={categories}
                giOptions={giOptions}
                techniqueTypes={techniqueTypes}
                difficulties={difficulties}
                onCancel={() => setCreating(false)}
                onCreated={(item) => {
                  setSelected((current) => [...current, item]);
                  setCreating(false);
                }}
              />
            ) : (
              <button className="btn btn-small" type="button" style={{ marginTop: 12 }} onClick={() => setCreating(true)}>
                Create new technique
              </button>
            )}
            {error ? <p className="form-error">{error}</p> : null}
          </aside>
        </div>
        <footer>
          <span className="meta">Adding a technique here links the class to the library. It does not copy the technique.</span>
          <div className="row">
            <button className="btn btn-ghost" type="button" onClick={onClose}>Cancel</button>
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => {
                if (!selected.length) {
                  setError("Select at least one technique, or close the picker.");
                  return;
                }
                onApply(selected);
                setSelected([]);
                onClose();
              }}
            >
              Add {selected.length || ""} to class
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

function QuickCreate({
  systems,
  categories,
  giOptions,
  techniqueTypes,
  difficulties,
  onCancel,
  onCreated,
}: {
  systems: Option[];
  categories: Option[];
  giOptions: LabeledValue[];
  techniqueTypes: LabeledValue[];
  difficulties: LabeledValue[];
  onCancel: () => void;
  onCreated: (item: PickedTechnique) => void;
}) {
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [systemId, setSystemId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [giStatus, setGiStatus] = useState(giOptions[2]?.value || "both");
  const [techniqueType, setTechniqueType] = useState("");
  const [difficulty, setDifficulty] = useState(difficulties.at(-1)?.value || "unspecified");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="stack"
      style={{ marginTop: 12 }}
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        const result = await quickTechniqueAction({ name, summary, systemId: systemId || null, categoryId: categoryId || null, giStatus, techniqueType: techniqueType || null, difficulty, confirmDuplicate: confirm });
        setPending(false);
        if (!result.ok) {
          setError(result.error || "Could not create it.");
          if (result.code === "duplicate_name") setConfirm(true);
          return;
        }
        onCreated({
          techniqueId: result.data!.id,
          name: result.data!.name,
          summary: result.data!.summary,
          systemName: systems.find((item) => item.id === systemId)?.name || null,
          notes: "",
        });
      }}
    >
      <strong>New technique</strong>
      <input className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Name" required aria-label="New technique name" />
      <textarea className="textarea" value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="Short summary" aria-label="Summary" />
      <select className="select" value={systemId} onChange={(event) => setSystemId(event.target.value)} aria-label="System">
        <option value="">System later</option>
        {systems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <select className="select" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} aria-label="Category">
        <option value="">Category later</option>
        {categories.filter((item) => !systemId || item.systemId === systemId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <select className="select" value={giStatus} onChange={(event) => setGiStatus(event.target.value)} aria-label="Gi applicability">
        {giOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
      <select className="select" value={techniqueType} onChange={(event) => setTechniqueType(event.target.value)} aria-label="Type">
        <option value="">Type later</option>
        {techniqueTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
      <select className="select" value={difficulty} onChange={(event) => setDifficulty(event.target.value)} aria-label="Difficulty">
        {difficulties.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
      {confirm ? <label className="check"><input type="checkbox" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} /> Save as a separate technique anyway</label> : null}
      {error ? <p className="form-error">{error}</p> : null}
      <div className="row">
        <button className="btn btn-primary btn-small" disabled={pending} type="submit">Save and select</button>
        <button className="btn btn-ghost btn-small" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
