"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveTechniqueAction } from "@/lib/actions/content";
import { RELATION_TYPES } from "@/lib/constants";
import type { LabeledValue } from "@/lib/types";

type Option = { id: string; name: string; systemId?: string };

export type TechniqueDraft = {
  name: string;
  slug: string;
  alternateNames: string;
  summary: string;
  explanation: string;
  steps: { id?: string; text: string }[];
  keyDetails: string;
  commonMistakes: string;
  techniqueTypes: string[];
  giStatus: "gi" | "nogi" | "both";
  difficulty: string;
  status: "draft" | "published" | "archived";
  systemIds: string[];
  primarySystemId: string;
  categoryIds: string[];
  primaryCategoryId: string;
  tagNames: string;
  relations: { targetId: string; type: string; notes: string }[];
};

export function TechniqueForm({
  techniqueId,
  initial,
  systems,
  categories,
  techniques,
  giOptions,
  techniqueTypes,
  difficulties,
}: {
  techniqueId?: string;
  initial: TechniqueDraft;
  systems: Option[];
  categories: Option[];
  techniques: Option[];
  giOptions: LabeledValue[];
  techniqueTypes: LabeledValue[];
  difficulties: LabeledValue[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();

  function update<K extends keyof TechniqueDraft>(key: K, value: TechniqueDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function toggle(list: string[], id: string) {
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  }

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        setError("");
        startTransition(async () => {
          const result = await saveTechniqueAction(
            {
              name: draft.name,
              slug: draft.slug || null,
              confirmDuplicate: confirm,
              alternateNames: draft.alternateNames.split(",").map((item) => item.trim()).filter(Boolean),
              summary: draft.summary,
              explanation: draft.explanation,
              steps: draft.steps.filter((step) => step.text.trim()),
              keyDetails: draft.keyDetails.split("\n").map((item) => item.trim()).filter(Boolean),
              commonMistakes: draft.commonMistakes.split("\n").map((item) => item.trim()).filter(Boolean),
              techniqueTypes: draft.techniqueTypes,
              giStatus: draft.giStatus,
              difficulty: draft.difficulty,
              status: draft.status,
              systemIds: draft.systemIds,
              primarySystemId: draft.primarySystemId || null,
              categoryIds: draft.categoryIds,
              primaryCategoryId: draft.primaryCategoryId || null,
              tagNames: draft.tagNames.split(",").map((item) => item.trim()).filter(Boolean),
              relations: draft.relations.filter((item) => item.targetId),
            },
            techniqueId,
          );
          if (!result.ok) {
            setError(result.error || "Could not save.");
            if (result.code === "duplicate_name") setConfirm(true);
            return;
          }
          router.push(`/techniques/${result.data?.slug}`);
          router.refresh();
        });
      }}
    >
      <section className="card stack" id="details">
        <div className="kicker">Identity</div>
        <label className="field"><span>Name</span><input className="input" value={draft.name} onChange={(event) => update("name", event.target.value)} required /></label>
        <label className="field"><span>Other names, separated by commas</span><input className="input" value={draft.alternateNames} onChange={(event) => update("alternateNames", event.target.value)} placeholder="RNC, Mata Leao" /></label>
        <label className="field"><span>Short summary</span><textarea className="textarea" value={draft.summary} onChange={(event) => update("summary", event.target.value)} /></label>
        {techniqueId ? (
          <label className="field">
            <span>Web address</span>
            <input className="input" value={draft.slug} onChange={(event) => update("slug", event.target.value)} />
            <span className="help">Changing this keeps the old address working.</span>
          </label>
        ) : null}
        <div className="form-grid">
          <label className="field">
            <span>Status</span>
            <select className="select" value={draft.status} onChange={(event) => update("status", event.target.value as TechniqueDraft["status"])}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="field">
            <span>Gi applicability</span>
            <select className="select" value={draft.giStatus} onChange={(event) => update("giStatus", event.target.value as TechniqueDraft["giStatus"])}>
              {giOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Difficulty</span>
            <select className="select" value={draft.difficulty} onChange={(event) => update("difficulty", event.target.value)}>
              {difficulties.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        </div>
        <div className="checks">
          {techniqueTypes.map((item) => (
            <label key={item.value} className="check">
              <input type="checkbox" checked={draft.techniqueTypes.includes(item.value)} onChange={() => update("techniqueTypes", toggle(draft.techniqueTypes, item.value))} />
              {item.label}
            </label>
          ))}
        </div>
      </section>

      <section className="card stack" id="filing">
        <div className="kicker">Where it lives</div>
        <p className="help">A technique can sit in more than one system. Nested names show the path, such as Passing / Outside passing / Throw-by.</p>
        <div className="checks">
          {systems.map((system) => (
            <label key={system.id} className="check">
              <input type="checkbox" checked={draft.systemIds.includes(system.id)} onChange={() => {
                const systemIds = toggle(draft.systemIds, system.id);
                update("systemIds", systemIds);
                if (!systemIds.includes(draft.primarySystemId)) update("primarySystemId", systemIds[0] || "");
              }} />
              {system.name}
              <input type="radio" name="primarySystem" checked={draft.primarySystemId === system.id} onChange={() => update("primarySystemId", system.id)} aria-label={`Primary system ${system.name}`} />
            </label>
          ))}
        </div>
        <div className="checks">
          {categories.filter((category) => !draft.systemIds.length || draft.systemIds.includes(category.systemId || "")).map((category) => (
            <label key={category.id} className="check">
              <input type="checkbox" checked={draft.categoryIds.includes(category.id)} onChange={() => update("categoryIds", toggle(draft.categoryIds, category.id))} />
              {category.name}
              <input type="radio" name="primaryCategory" checked={draft.primaryCategoryId === category.id} onChange={() => update("primaryCategoryId", category.id)} aria-label={`Primary category ${category.name}`} />
            </label>
          ))}
        </div>
        <label className="field"><span>Tags, separated by commas</span><input className="input" value={draft.tagNames} onChange={(event) => update("tagNames", event.target.value)} /></label>
      </section>

      <section className="card stack" id="notes">
        <div className="kicker">Teaching notes</div>
        <label className="field">
          <span>Explanation</span>
          <textarea className="textarea" style={{ minHeight: 180 }} value={draft.explanation} onChange={(event) => update("explanation", event.target.value)} placeholder="Write in plain sentences. **bold**, lists with - and headings with ## are fine." />
        </label>
        <div className="stack">
          <span className="meta">Steps</span>
          {draft.steps.map((step, index) => (
            <div key={step.id || index} className="row">
              <input className="input" value={step.text} aria-label={`Step ${index + 1}`} onChange={(event) => {
                const steps = draft.steps.map((item, itemIndex) => itemIndex === index ? { ...item, text: event.target.value } : item);
                update("steps", steps);
              }} />
              <button className="btn btn-ghost btn-small" type="button" onClick={() => update("steps", draft.steps.filter((_, itemIndex) => itemIndex !== index))}>Remove</button>
            </div>
          ))}
          <button className="btn btn-small" type="button" onClick={() => update("steps", [...draft.steps, { text: "" }])}>Add step</button>
        </div>
        <label className="field"><span>Key details, one per line</span><textarea className="textarea" value={draft.keyDetails} onChange={(event) => update("keyDetails", event.target.value)} /></label>
        <label className="field"><span>Common mistakes, one per line</span><textarea className="textarea" value={draft.commonMistakes} onChange={(event) => update("commonMistakes", event.target.value)} /></label>
      </section>

      <section className="card stack" id="related">
        <div className="kicker">Related techniques</div>
        {draft.relations.map((relation, index) => (
          <div key={index} className="form-grid">
            <select className="select" value={relation.type} aria-label="Relationship" onChange={(event) => update("relations", draft.relations.map((item, itemIndex) => itemIndex === index ? { ...item, type: event.target.value } : item))}>
              {RELATION_TYPES.map((item) => <option key={item.value} value={item.value}>This technique {item.editor}</option>)}
            </select>
            <select className="select" value={relation.targetId} aria-label="Other technique" onChange={(event) => update("relations", draft.relations.map((item, itemIndex) => itemIndex === index ? { ...item, targetId: event.target.value } : item))}>
              <option value="">Choose a technique</option>
              {techniques.filter((item) => item.id !== techniqueId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>
        ))}
        <button className="btn btn-small" type="button" onClick={() => update("relations", [...draft.relations, { targetId: "", type: "related", notes: "" }])}>Add relationship</button>
      </section>
      {confirm ? <label className="check"><input type="checkbox" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} /> A technique with this name already exists. Save this as a separate one anyway.</label> : null}
      {error ? <p className="form-error">{error}</p> : null}
      <button className="btn btn-primary" disabled={pending} type="submit">{pending ? "Saving…" : "Save technique"}</button>
    </form>
  );
}
