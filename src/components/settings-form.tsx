"use client";

import { useActionState } from "react";
import type { ActionResult, PublicSettings } from "@/lib/types";

export function SettingsForm({ action, settings }: { action: (formData: FormData) => Promise<ActionResult>; settings: PublicSettings }) {
  const [state, formAction, pending] = useActionState(async (_state: ActionResult | null, formData: FormData) => action(formData), null);
  return (
    <form className="stack" action={formAction}>
      <section className="card stack">
        <h2>General</h2>
        <label className="field"><span>Site name</span><input className="input" name="siteName" defaultValue={settings.siteName} /></label>
        <label className="field"><span>Tagline</span><input className="input" name="tagline" defaultValue={settings.tagline} /></label>
        <label className="field"><span>Description</span><textarea className="textarea" name="description" defaultValue={settings.description} /></label>
        <div className="form-grid">
          <label className="field"><span>Timezone</span><input className="input" name="timezone" defaultValue={settings.timezone} /></label>
          <label className="field"><span>Date format</span>
            <select className="select" name="dateFormat" defaultValue={settings.dateFormat}><option value="dmy">28 Nov 2026</option><option value="mdy">Nov 28, 2026</option></select>
          </label>
          <label className="field"><span>Week starts</span>
            <select className="select" name="weekStartsOn" defaultValue={settings.weekStartsOn}><option value="monday">Monday</option><option value="sunday">Sunday</option></select>
          </label>
          <label className="field"><span>Who can browse without an account</span>
            <select className="select" name="browsePolicy" defaultValue={settings.browsePolicy}><option value="private">Signed-in people only</option><option value="public">Anyone can read published notes</option></select>
          </label>
        </div>
      </section>
      <section className="card stack">
        <h2>Appearance</h2>
        <div className="form-grid">
          <label className="field"><span>Theme</span>
            <select className="select" name="theme" defaultValue={settings.theme}><option value="dark">Dark</option><option value="light">Light</option><option value="system">Match the device</option></select>
          </label>
          <label className="field"><span>Accent</span>
            <select className="select" name="accent" defaultValue={settings.accent}><option value="gold">Gold</option><option value="moss">Moss</option><option value="clay">Clay</option><option value="steel">Steel</option></select>
          </label>
          <label className="field"><span>Density</span>
            <select className="select" name="density" defaultValue={settings.density}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></select>
          </label>
        </div>
        <p className="help">Theme and accent also follow this browser after you pick them in the account menu. The values here are the default for a new browser.</p>
      </section>
      <section className="card stack">
        <h2>Defaults</h2>
        <div className="form-grid">
          <label className="field"><span>New class status</span>
            <select className="select" name="defaultClassStatus" defaultValue={settings.defaultClassStatus}><option value="completed">Completed</option><option value="planned">Planned</option></select>
          </label>
          <label className="field"><span>New class type</span>
            <select className="select" name="defaultClassType" defaultValue={settings.defaultClassType}>{settings.classTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
          </label>
          <label className="field"><span>Default class length, minutes</span><input className="input" name="defaultDurationMinutes" type="number" min={15} defaultValue={settings.defaultDurationMinutes} /></label>
          <label className="field"><span>New technique status</span>
            <select className="select" name="defaultTechniqueStatus" defaultValue={settings.defaultTechniqueStatus}><option value="draft">Draft</option><option value="published">Published</option></select>
          </label>
          <label className="field"><span>Default difficulty</span>
            <select className="select" name="defaultDifficulty" defaultValue={settings.defaultDifficulty}>{settings.difficulties.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
          </label>
          <label className="field"><span>Default gi value</span>
            <select className="select" name="defaultGiStatus" defaultValue={settings.defaultGiStatus}>{settings.giOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select>
          </label>
          <label className="field"><span>Default sort</span>
            <select className="select" name="defaultSort" defaultValue={settings.defaultSort}>
              <option value="recent">Recently added</option>
              <option value="alpha">Alphabetical</option>
              <option value="taught">Recently taught</option>
              <option value="frequent">Most taught</option>
            </select>
          </label>
        </div>
        <label className="check"><input type="checkbox" name="draftsInSearch" value="1" defaultChecked={settings.draftsInSearch} /> Include drafts when instructors search</label>
        <label className="field"><span>Class types, one per line</span><textarea className="textarea" name="classTypes" defaultValue={settings.classTypes.map((item) => item.label).join("\n")} /></label>
        <label className="field"><span>Technique types, one per line</span><textarea className="textarea" name="techniqueTypes" defaultValue={settings.techniqueTypes.map((item) => item.label).join("\n")} /></label>
        <label className="field"><span>Difficulty labels, one per line</span><textarea className="textarea" name="difficulties" defaultValue={settings.difficulties.map((item) => item.label).join("\n")} /></label>
      </section>
      <section className="card stack">
        <h2>Uploads</h2>
        <div className="form-grid">
          <label className="field"><span>Max video MB</span><input className="input" type="number" name="maxVideoUploadMb" defaultValue={settings.maxVideoUploadMb} /></label>
          <label className="field"><span>Max image MB</span><input className="input" type="number" name="maxImageUploadMb" defaultValue={settings.maxImageUploadMb} /></label>
        </div>
        <p className="help">These cannot go above the ceilings in the environment file.</p>
        <label className="field"><span>Help text shown beside the uploader</span><textarea className="textarea" name="uploadHelp" defaultValue={settings.uploadHelp} /></label>
      </section>
      {state?.error ? <p className="form-error">{state.error}</p> : null}
      {state?.ok ? <p className="meta">{state.message}</p> : null}
      <button className="btn btn-primary" disabled={pending} type="submit">{pending ? "Saving…" : "Save settings"}</button>
    </form>
  );
}
