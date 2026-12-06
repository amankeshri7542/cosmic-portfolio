"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { AVAILABILITY_STATES, DEFAULT_LINES, MAX_NOTE, availabilityLine, type Availability, type AvailabilityState, type ResumeFile } from "@/lib/studio/site-types";
import { ApiError, studio, type Setup, type SiteStatus } from "./api";
import { bytes, when } from "./format";
import s from "./studio.module.css";

const STATE_LABELS: Record<AvailabilityState, { name: string; hint: string }> = {
  open: { name: "Open", hint: "Taking on new work. Shows the “Start a brief” link." },
  limited: { name: "Limited", hint: "Room for a little. Keeps the brief link." },
  closed: { name: "Closed", hint: "Not taking work. The brief link is hidden." },
};
const STORAGE = { blob: "Vercel Blob", local: "This computer (development)", none: "Not configured" };
const EMAIL = { on: "On (Gmail)", log: "Printed to the server log (development)", off: "Not configured: messages are kept here only" };

export function Site({ onExpired }: { onExpired: () => void }) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [status, setStatus] = useState<SiteStatus | null>(null);
  const [saved, setSaved] = useState<Availability | null>(null);
  const [draft, setDraft] = useState<Availability>({ state: "open", note: "" });
  const [resume, setResume] = useState<ResumeFile | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "upload" | "remove" | "others">("");
  const [confirm, setConfirm] = useState<"" | "remove" | "others">("");
  const file = useRef<HTMLInputElement>(null);
  const noteId = useId();

  const fail = useCallback((e: unknown, what: string) => {
    if (e instanceof ApiError && e.status === 401) return onExpired();
    setError(e instanceof Error ? e.message : what);
  }, [onExpired]);

  useEffect(() => {
    studio.settings()
      .then((r) => {
        setSetup(r.setup);
        setStatus(r.status);
        if (r.settings) {
          setSaved(r.settings.availability);
          setDraft(r.settings.availability);
          setResume(r.settings.resume);
        }
      })
      .catch((e) => fail(e, "Couldn’t load the site settings."));
  }, [fail]);

  const say = (m: string) => { setNote(m); setError(""); };

  async function saveAvailability(e: React.FormEvent) {
    e.preventDefault();
    setBusy("save");
    try {
      const a = await studio.saveAvailability(draft);
      setSaved(a);
      setDraft(a);
      say("Saved. The home page shows it now.");
    } catch (err) {
      fail(err, "Couldn’t save.");
    } finally {
      setBusy("");
    }
  }

  async function upload(f: File) {
    if (status && f.size > status.maxResumeBytes) return setError(`That file is ${bytes(f.size)}. The PDF must be ${bytes(status.maxResumeBytes)} or smaller.`);
    if (f.type && f.type !== "application/pdf") return setError("That file isn’t a PDF.");
    setBusy("upload");
    try {
      const r = await studio.uploadResume(f);
      setResume(r);
      say(resume ? "New PDF uploaded. The old one is gone." : "PDF uploaded. /resume now offers it as a download.");
    } catch (err) {
      fail(err, "Upload failed.");
    } finally {
      setBusy("");
    }
  }

  async function removeResume() {
    setBusy("remove");
    try {
      await studio.removeResume();
      setResume(null);
      setConfirm("");
      say("PDF removed. /resume.pdf now says there is none, and the download button is gone.");
    } catch (err) {
      fail(err, "Couldn’t remove it.");
    } finally {
      setBusy("");
    }
  }

  async function signOutOthers() {
    setBusy("others");
    try {
      const r = await studio.signOutOthers();
      setConfirm("");
      say(r.signedOut === 0 ? "No other browsers were signed in." : `Signed out ${r.signedOut} other ${r.signedOut === 1 ? "browser" : "browsers"}.`);
    } catch (err) {
      fail(err, "Couldn’t sign the others out.");
    } finally {
      setBusy("");
    }
  }

  if (!setup) {
    return (
      <div className={s.page}>
        <h1 className={s.title}>Site</h1>
        {error ? <p className={s.error} role="alert">{error}</p> : <p className={s.muted} aria-busy="true">Loading…</p>}
      </div>
    );
  }

  const ready = setup.ready;
  const changed = !!saved && (saved.state !== draft.state || saved.note !== draft.note.trim());

  return (
    <div className={`${s.page} ${s.narrow}`}>
      <header className={s.head}>
        <div>
          <p className={s.eyebrow}>Changes here go live without a deploy</p>
          <h1 className={s.title}>Site</h1>
        </div>
      </header>

      {!ready && <p className={s.setupNote}>Finish setup on the Overview to change these. Until then the site keeps its current wording and has no PDF.</p>}
      {error && <p className={s.error} role="alert">{error}</p>}
      <p className={note ? s.ok : "visually-hidden"} role="status" aria-live="polite">{note}</p>

      <section className={s.card} aria-labelledby="avail-h">
        <div className={s.cardHead}>
          <h2 id="avail-h" className={s.cardTitle}>Availability</h2>
        </div>
        <form onSubmit={saveAvailability} className={s.form}>
          <fieldset className={s.choices} disabled={!ready}>
            <legend className="visually-hidden">Are you taking on new work?</legend>
            {AVAILABILITY_STATES.map((st) => (
              <label key={st} className={s.choice} data-state={st}>
                <input type="radio" name="availability" value={st} checked={draft.state === st} onChange={() => setDraft((d) => ({ ...d, state: st }))} />
                <span className={s.choiceName}>{STATE_LABELS[st].name}</span>
                <span className={s.choiceHint}>{STATE_LABELS[st].hint}</span>
              </label>
            ))}
          </fieldset>
          <div className={s.field}>
            <label htmlFor={noteId} className={s.fieldLabel}>Your own words <span className={s.muted}>(optional, {draft.note.length}/{MAX_NOTE})</span></label>
            <p className={s.muted} id={`${noteId}-hint`}>Empty means: “{DEFAULT_LINES[draft.state]}”</p>
            <input id={noteId} value={draft.note} maxLength={MAX_NOTE} disabled={!ready} placeholder="Leave empty for the standard line" aria-describedby={`${noteId}-hint`} onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))} />
          </div>
          <div className={s.preview} aria-label="How the home page will read">
            <span className={s.previewLabel}>On the home page</span>
            <span className={s.previewLine}>
              {availabilityLine({ state: draft.state, note: draft.note })}{" "}
              {draft.state !== "closed" ? <><u>Start a brief →</u> or <u>step outside ↓</u></> : <u>Step outside ↓</u>}
            </span>
          </div>
          <p className={s.row}>
            <button type="submit" className="button button--solid" disabled={!ready || !changed || busy === "save"}>{busy === "save" ? "Saving…" : "Save"}</button>
            {!changed && saved && <span className={s.muted}>This is what the site shows now.</span>}
          </p>
        </form>
      </section>

      <section className={s.card} aria-labelledby="cv-h">
        <div className={s.cardHead}>
          <h2 id="cv-h" className={s.cardTitle}>Résumé PDF</h2>
        </div>
        {resume ? (
          <dl className={s.facts}>
            <div><dt>File</dt><dd className={s.mono}>{resume.name}</dd></div>
            <div><dt>Size</dt><dd>{bytes(resume.bytes)}</dd></div>
            <div><dt>Uploaded</dt><dd>{when(resume.uploadedAt)}</dd></div>
            <div><dt>Public address</dt><dd><a href="/resume.pdf" target="_blank" rel="noopener" className={s.mono}>/resume.pdf</a></dd></div>
          </dl>
        ) : (
          <p className={s.muted}>No PDF yet. The /resume page shows the web version only; upload a PDF and it gains a “Download PDF” button, and /resume.pdf starts working.</p>
        )}
        <p className={s.row}>
          <label className={`button ${s.fileBtn} ${resume ? "" : "button--solid"}`} aria-disabled={!ready || busy === "upload" || undefined}>
            {busy === "upload" ? "Uploading…" : resume ? "Replace PDF" : "Upload PDF"}
            <input ref={file} className="visually-hidden" type="file" accept="application/pdf,.pdf" disabled={!ready || busy === "upload"} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
          </label>
          {resume && confirm !== "remove" && <button type="button" className={`button ${s.dangerBtn}`} onClick={() => setConfirm("remove")}>Remove</button>}
          <span className={s.muted}>PDF only, up to {status ? bytes(status.maxResumeBytes) : "4 MB"}.</span>
        </p>
        {confirm === "remove" && (
          <div className={s.confirm} role="alertdialog" aria-labelledby="rm-q">
            <p id="rm-q"><b>Remove the PDF?</b> The download button disappears and /resume.pdf stops working until you upload another.</p>
            <div className={s.row}>
              <button type="button" className={`button ${s.dangerSolid}`} onClick={removeResume} disabled={busy === "remove"} autoFocus>{busy === "remove" ? "Removing…" : "Remove PDF"}</button>
              <button type="button" className="button" onClick={() => setConfirm("")}>Keep it</button>
            </div>
          </div>
        )}
      </section>

      <section className={s.card} aria-labelledby="status-h">
        <div className={s.cardHead}>
          <h2 id="status-h" className={s.cardTitle}>Behind the scenes</h2>
        </div>
        {status && (
          <dl className={s.facts}>
            <div><dt>Version live</dt><dd className={s.mono}>{status.version}{status.builtAt ? ` · built ${when(status.builtAt)}` : ""}</dd></div>
            <div><dt>Database</dt><dd>{setup.database ? (setup.ready ? "Connected, set up" : "Connected, setup not finished") : "Not connected"}</dd></div>
            <div><dt>File storage</dt><dd>{STORAGE[status.storage]}</dd></div>
            <div><dt>Contact form email</dt><dd>{EMAIL[status.email]}</dd></div>
          </dl>
        )}
        <p className={s.row}>
          {confirm !== "others" && <button type="button" className="button" onClick={() => setConfirm("others")}>Sign out other browsers</button>}
          <span className={s.muted}>Use this if you signed in somewhere you shouldn’t stay signed in.</span>
        </p>
        {confirm === "others" && (
          <div className={s.confirm} role="alertdialog" aria-labelledby="so-q">
            <p id="so-q"><b>Sign out everywhere else?</b> This browser stays signed in.</p>
            <div className={s.row}>
              <button type="button" className="button button--solid" onClick={signOutOthers} disabled={busy === "others"} autoFocus>{busy === "others" ? "Signing out…" : "Sign them out"}</button>
              <button type="button" className="button" onClick={() => setConfirm("")}>Cancel</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
