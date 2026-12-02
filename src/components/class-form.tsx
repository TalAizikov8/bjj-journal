"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { classCopyAction, saveClassAction, systemTechniquesAction } from "@/lib/actions/content";
import type { LabeledValue } from "@/lib/types";
import { TechniquePicker, type PickedTechnique } from "./technique-picker";

type Person = { id: string; name: string };

export type ClassDraft = {
  title: string;
  classDate: string;
  startTime: string;
  endTime: string;
  classType: string;
  status: "planned" | "completed" | "cancelled";
  description: string;
  objectives: string;
  notes: string;
  warmupNotes: string;
  reflections: string;
  instructors: { userId: string | null; label: string }[];
  techniques: PickedTechnique[];
};

export function ClassForm({
  mode,
  classId,
  initial,
  classTypes,
  users,
  systems,
  tags,
  giOptions,
  techniqueTypes,
  difficulties,
  duration,
  pastClasses,
}: {
  mode: "create" | "edit";
  classId?: string;
  initial: ClassDraft;
  classTypes: LabeledValue[];
  users: Person[];
  systems: { id: string; name: string; depth?: number }[];
  tags: { id: string; name: string }[];
  giOptions: LabeledValue[];
  techniqueTypes: LabeledValue[];
  difficulties: LabeledValue[];
  duration: number;
  pastClasses: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(initial);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [systemId, setSystemId] = useState("");
  const [sourceClassId, setSourceClassId] = useState("");
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();
  const [filling, startFill] = useTransition();
  const [reordering, setReordering] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const techniquesRef = useRef(draft.techniques);
  techniquesRef.current = draft.techniques;

  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  function update<K extends keyof ClassDraft>(key: K, value: ClassDraft[K]) {
    setDirty(true);
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function placeDragged(clientY: number) {
    const id = draggingIdRef.current;
    const techniques = techniquesRef.current;
    const list = listRef.current;
    if (!id || !list) return;
    const from = techniques.findIndex((item) => item.techniqueId === id);
    if (from < 0) return;
    const rows = [...list.querySelectorAll<HTMLElement>("[data-tech-id]")];
    let to = from;
    rows.forEach((row, index) => {
      if (index === from) return;
      const box = row.getBoundingClientRect();
      const mid = box.top + box.height / 2;
      if (index > from && clientY > mid) to = index;
      if (index < from && clientY < mid) to = Math.min(to, index);
    });
    if (to === from) return;
    const next = [...techniques];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    techniquesRef.current = next;
    update("techniques", next);
  }

  const placeDraggedRef = useRef(placeDragged);
  placeDraggedRef.current = placeDragged;

  function finishDrag() {
    draggingIdRef.current = null;
    setDraggingId(null);
  }

  useEffect(() => {
    const list = listRef.current;
    if (!reordering || !list) return;
    const reorderList = list;
    let activeId: string | null = null;

    function onDown(event: PointerEvent) {
      if (event.button !== 0) return;
      const row = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-tech-id]") : null;
      const id = row?.getAttribute("data-tech-id");
      if (!id) return;
      event.preventDefault();
      activeId = id;
      draggingIdRef.current = id;
      setDraggingId(id);
      reorderList.setPointerCapture(event.pointerId);
    }

    function onMove(event: PointerEvent) {
      if (!activeId) return;
      event.preventDefault();
      placeDraggedRef.current(event.clientY);
    }

    function onUp(event: PointerEvent) {
      if (!activeId || event.pointerId === undefined) return;
      activeId = null;
      draggingIdRef.current = null;
      setDraggingId(null);
    }

    reorderList.addEventListener("pointerdown", onDown, { passive: false });
    reorderList.addEventListener("pointermove", onMove, { passive: false });
    reorderList.addEventListener("pointerup", onUp);
    reorderList.addEventListener("pointercancel", onUp);
    return () => {
      reorderList.removeEventListener("pointerdown", onDown);
      reorderList.removeEventListener("pointermove", onMove);
      reorderList.removeEventListener("pointerup", onUp);
      reorderList.removeEventListener("pointercancel", onUp);
    };
  }, [reordering]);

  function move(index: number, direction: -1 | 1) {
    const next = [...draft.techniques];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    update("techniques", next);
  }

  const zoomed = reordering && draft.techniques.length > 1;

  return (
    <form
      className={zoomed ? "stack reorder-mode" : "stack"}
      onSubmit={(event) => {
        event.preventDefault();
        setError("");
        startTransition(async () => {
          const result = await saveClassAction(
            {
              ...draft,
              startTime: draft.startTime || null,
              endTime: draft.endTime || null,
              techniques: draft.techniques.map((item) => ({ techniqueId: item.techniqueId, notes: item.notes, concept: Boolean(item.concept) })),
            },
            classId,
          );
          if (!result.ok) {
            setError(result.error || "Could not save the class.");
            return;
          }
          setDirty(false);
          router.push(`/classes/${result.data?.id}`);
          router.refresh();
        });
      }}
    >
      <div className="form-grid">
        <label className="field" style={{ gridColumn: "1 / -1" }}>
          <span>Title</span>
          <input className="input" value={draft.title} onChange={(event) => update("title", event.target.value)} required />
        </label>
        <label className="field">
          <span>Date</span>
          <input className="input" type="date" value={draft.classDate} onChange={(event) => update("classDate", event.target.value)} required />
        </label>
        <label className="field">
          <span>Class type</span>
          <select className="select" value={draft.classType} onChange={(event) => update("classType", event.target.value)}>
            {classTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label className="field">
          <span>Start</span>
          <input className="input" type="time" value={draft.startTime} onChange={(event) => {
            const start = event.target.value;
            update("startTime", start);
            if (start && !draft.endTime) {
              const [h, m] = start.split(":").map(Number);
              const total = h * 60 + m + duration;
              const end = `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
              setDraft((current) => ({ ...current, startTime: start, endTime: end }));
            }
          }} />
        </label>
        <label className="field">
          <span>End</span>
          <input className="input" type="time" value={draft.endTime} onChange={(event) => update("endTime", event.target.value)} />
        </label>
        <label className="field">
          <span>Status</span>
          <select className="select" value={draft.status} onChange={(event) => update("status", event.target.value as ClassDraft["status"])}>
            <option value="planned">Planned</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
        <label className="field">
          <span>Instructor</span>
          <select
            className="select"
            value={draft.instructors[0]?.userId || ""}
            onChange={(event) => {
              const person = users.find((item) => item.id === event.target.value);
              update("instructors", person ? [{ userId: person.id, label: person.name }] : []);
            }}
          >
            <option value="">No account selected</option>
            {users.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select>
        </label>
      </div>
      <label className="field">
        <span>Guest instructor name</span>
        <input
          className="input"
          placeholder="Optional, if they do not have an account"
          value={draft.instructors.find((item) => !item.userId)?.label || ""}
          onChange={(event) => {
            const guests = event.target.value.trim();
            const account = draft.instructors.filter((item) => item.userId);
            update("instructors", guests ? [...account, { userId: null, label: guests }] : account);
          }}
        />
      </label>

      <section className="card stack reorder-host">
        <div className="spread">
          <div>
            <div className="kicker">{zoomed ? "Reorder" : "Teaching order"}</div>
            <h2>{zoomed ? "Drag the titles" : "Techniques in this class"}</h2>
          </div>
          <div className="row">
            {zoomed ? (
              <button className="btn btn-primary" type="button" onClick={() => { finishDrag(); setReordering(false); }}>Done</button>
            ) : (
              <>
                {draft.techniques.length > 1 ? (
                  <button className="btn" type="button" onClick={() => setReordering(true)}>Reorder</button>
                ) : null}
                <button className="btn btn-primary" type="button" onClick={() => setPicker(true)}>Choose from library</button>
              </>
            )}
          </div>
        </div>
        {zoomed ? (
          <div className="reorder-zoom">
            <p className="help">Titles only. Drag a row to change the teaching order, then come back for notes.</p>
            <div className="reorder-list" data-reorder-list ref={listRef}>
              {draft.techniques.map((item, index) => (
                <div
                  key={item.techniqueId}
                  className={draggingId === item.techniqueId ? "reorder-row dragging" : "reorder-row"}
                  data-tech-id={item.techniqueId}
                  aria-label={`Drag ${item.name}`}
                >
                  <span className="reorder-index">{index + 1}</span>
                  <strong>{item.name}</strong>
                  <span className="reorder-grip" aria-hidden="true">
                    <svg viewBox="0 0 20 20" width="18" height="18"><path d="M5 6h10M5 10h10M5 14h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
        <>
        <div className="form-grid">
          <label className="field">
            <span>From a system</span>
            <select className="select" value={systemId} onChange={(event) => setSystemId(event.target.value)} aria-label="System to build this class from">
              <option value="">Choose a system</option>
              {systems.map((system) => <option key={system.id} value={system.id}>{system.name}</option>)}
            </select>
          </label>
          <div className="field">
            <span>Add them in teaching order</span>
            <button
              className="btn"
              type="button"
              disabled={!systemId || filling}
              onClick={() => {
                setNotice("");
                startFill(async () => {
                  const result = await systemTechniquesAction(systemId);
                  if (!result.ok || !result.data) {
                    setNotice(result.error || "Could not load that system.");
                    return;
                  }
                  setDraft((current) => {
                    const known = new Set(current.techniques.map((item) => item.techniqueId));
                    const next = result.data!.techniques.filter((item) => !known.has(item.techniqueId));
                    queueMicrotask(() => {
                      setNotice((existing) => next.length
                        ? `Added ${next.length} from that system. Use Reorder to drag the titles into teaching order.`
                        : existing.startsWith("Added")
                          ? existing
                          : result.data!.techniques.length
                            ? "Those techniques are already on this class."
                            : "Nothing calls that system, or a system inside it, home.");
                    });
                    if (!next.length) return current;
                    return { ...current, techniques: [...current.techniques, ...next] };
                  });
                  setDirty(true);
                });
              }}
            >
              Add the system’s techniques
            </button>
          </div>
          <label className="field">
            <span>From a past class</span>
            <select className="select" value={sourceClassId} onChange={(event) => setSourceClassId(event.target.value)} aria-label="Past class to copy">
              <option value="">Choose a class</option>
              {pastClasses.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </label>
          <div className="field">
            <span>Copy its techniques</span>
            <button
              className="btn"
              type="button"
              disabled={!sourceClassId || filling}
              onClick={() => {
                setNotice("");
                startFill(async () => {
                  const result = await classCopyAction(sourceClassId);
                  if (!result.ok || !result.data) {
                    setNotice(result.error || "Could not copy that class.");
                    return;
                  }
                  const source = result.data;
                  setDraft((current) => {
                    const known = new Set(current.techniques.map((item) => item.techniqueId));
                    const next = source.techniques.filter((item) => !known.has(item.techniqueId));
                    queueMicrotask(() => {
                      setNotice((existing) => next.length
                        ? `Copied ${next.length} techniques. The order matches that class, and you can still move them.`
                        : existing.startsWith("Copied")
                          ? existing
                          : source.techniques.length
                            ? "Those techniques are already on this class."
                            : "That class has no techniques to add.");
                    });
                    return {
                      ...current,
                      title: current.title.trim() ? current.title : source.title,
                      description: current.description.trim() ? current.description : source.description,
                      objectives: current.objectives.trim() ? current.objectives : source.objectives,
                      warmupNotes: current.warmupNotes.trim() ? current.warmupNotes : source.warmupNotes,
                      notes: current.notes.trim() ? current.notes : source.notes,
                      techniques: [...current.techniques, ...next],
                    };
                  });
                  setDirty(true);
                });
              }}
            >
              Copy that class
            </button>
          </div>
        </div>
        <p className="help">A system adds every technique that calls it, or a system inside it, home. A past class copies its teaching order and which ones are concepts. Turn Concept on when you only mentioned a technique. Those stay off the taught counts.</p>
        {notice ? <p className="meta">{notice}</p> : null}
        {draft.techniques.length === 0 ? (
          <div className="empty">
            <p>No techniques yet. Pick existing ones from the shared library, or create a missing one without leaving this class.</p>
          </div>
        ) : (
          draft.techniques.map((item, index) => (
            <div key={item.techniqueId} className="card">
              <div className="spread">
                <strong>{index + 1}. {item.name}</strong>
                <div className="row">
                  <button
                    className={item.concept ? "btn btn-small btn-primary" : "btn btn-ghost btn-small"}
                    type="button"
                    aria-pressed={Boolean(item.concept)}
                    onClick={() => update("techniques", draft.techniques.map((row) => row.techniqueId === item.techniqueId ? { ...row, concept: !row.concept } : row))}
                  >
                    Concept
                  </button>
                  <button className="btn btn-ghost btn-small" type="button" onClick={() => move(index, -1)} aria-label={`Move ${item.name} up`}>Up</button>
                  <button className="btn btn-ghost btn-small" type="button" onClick={() => move(index, 1)} aria-label={`Move ${item.name} down`}>Down</button>
                  <button className="btn btn-ghost btn-small" type="button" onClick={() => update("techniques", draft.techniques.filter((row) => row.techniqueId !== item.techniqueId))}>Remove</button>
                </div>
              </div>
              <p className="meta">{item.systemName}</p>
              <label className="field">
                <span>Note for this class only</span>
                <textarea className="textarea" value={item.notes} onChange={(event) => {
                  const techniques = draft.techniques.map((row) => row.techniqueId === item.techniqueId ? { ...row, notes: event.target.value } : row);
                  update("techniques", techniques);
                }} placeholder="What to emphasise this time. This does not change the technique page." />
              </label>
            </div>
          ))
        )}
        </>
        )}
      </section>

      <label className="field">
        <span>What this class is for</span>
        <textarea className="textarea" value={draft.description} onChange={(event) => update("description", event.target.value)} />
      </label>
      <label className="field">
        <span>Objectives</span>
        <textarea className="textarea" value={draft.objectives} onChange={(event) => update("objectives", event.target.value)} />
      </label>
      <label className="field">
        <span>Warm-up</span>
        <textarea className="textarea" value={draft.warmupNotes} onChange={(event) => update("warmupNotes", event.target.value)} />
      </label>
      <label className="field">
        <span>Private notes</span>
        <textarea className="textarea" value={draft.notes} onChange={(event) => update("notes", event.target.value)} />
        <span className="help">Visible to instructors, not to viewers.</span>
      </label>
      <label className="field">
        <span>After class</span>
        <textarea className="textarea" value={draft.reflections} onChange={(event) => update("reflections", event.target.value)} />
      </label>
      {error ? <p className="form-error">{error}</p> : null}
      <div className="row">
        <button className="btn btn-primary" disabled={pending} type="submit">{pending ? "Saving…" : mode === "create" ? "Save class" : "Save changes"}</button>
      </div>
      <TechniquePicker
        open={picker}
        already={draft.techniques.map((item) => item.techniqueId)}
        systems={systems}
        tags={tags}
        giOptions={giOptions}
        techniqueTypes={techniqueTypes}
        difficulties={difficulties}
        onClose={() => setPicker(false)}
        onApply={(items) => {
          const known = new Set(draft.techniques.map((item) => item.techniqueId));
          update("techniques", [...draft.techniques, ...items.filter((item) => !known.has(item.techniqueId))]);
        }}
      />
    </form>
  );
}
