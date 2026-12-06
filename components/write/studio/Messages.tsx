"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, studio, type Message, type MessageList } from "./api";
import { ago, when } from "./format";
import s from "./studio.module.css";

type Props = { selected: number | null; onSelect: (id: number | null) => void; onUnread: (n: number) => void; onExpired: () => void };

const EMAIL = /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/;
function replyHref(m: Message) {
  if (!EMAIL.test(m.email)) return null;
  const subject = "Re: your message on amankeshri.com";
  const quoted = m.message.split("\n").slice(0, 12).map((l) => `> ${l}`).join("\n");
  const body = `Hi ${m.name.split(" ")[0] || "there"},\n\n\n\nOn ${when(m.createdAt)} you wrote:\n${quoted}`;
  return `mailto:${m.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function Messages({ selected, onSelect, onUnread, onExpired }: Props) {
  const [spam, setSpam] = useState(false);
  const [list, setList] = useState<MessageList | null>(null);
  const [open, setOpen] = useState<Message | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const reader = useRef<HTMLHeadingElement>(null);

  const fail = useCallback((e: unknown, what: string) => {
    if (e instanceof ApiError && e.status === 401) return onExpired();
    setError(e instanceof ApiError && e.status === 409 ? "Finish setup on the Overview first." : e instanceof Error ? e.message : what);
  }, [onExpired]);

  const [attempt, setAttempt] = useState(0);
  const load = () => setAttempt((n) => n + 1);

  useEffect(() => {
    let live = true;
    studio.messages({ spam })
      .then((l) => {
        if (!live) return;
        setList(l);
        onUnread(l.counts.unread);
        setError("");
      })
      .catch((e) => { if (live) fail(e, "Couldn’t load messages."); });
    return () => { live = false; };
  }, [spam, attempt, onUnread, fail]);

  // Open the selected message (from a click or a /write?view=messages&id=… address) and mark it read.
  useEffect(() => {
    if (selected === null) return;
    let live = true;
    studio.message(selected)
      .then(async (m) => {
        if (!live) return;
        setConfirming(false);
        setOpen(m);
        requestAnimationFrame(() => reader.current?.focus());
        if (!m.read) {
          const updated = await studio.markRead(m.id, true);
          if (!live) return;
          setOpen(updated);
          setList((l) => l && { ...l, messages: l.messages.map((x) => (x.id === m.id ? { ...x, read: true } : x)), counts: { ...l.counts, unread: Math.max(0, l.counts.unread - (m.status === "spam" ? 0 : 1)) } });
        }
      })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 404) { setStatus("That message no longer exists."); onSelect(null); }
        else fail(e, "Couldn’t open that message.");
      });
    return () => { live = false; };
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (list) onUnread(list.counts.unread); }, [list?.counts.unread]); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggleRead() {
    if (!open) return;
    try {
      const m = await studio.markRead(open.id, !open.read);
      setOpen(m);
      setList((l) => l && { ...l, messages: l.messages.map((x) => (x.id === m.id ? { ...x, read: m.read } : x)), counts: { ...l.counts, unread: Math.max(0, l.counts.unread + (m.status === "spam" ? 0 : m.read ? -1 : 1)) } });
      setStatus(m.read ? "Marked as read." : "Marked as unread.");
    } catch (e) {
      fail(e, "Couldn’t change that.");
    }
  }

  async function remove() {
    if (!open) return;
    setBusy(true);
    try {
      await studio.deleteMessage(open.id);
      setStatus(`Deleted the message from ${open.name || open.email}.`);
      setConfirming(false);
      onSelect(null);
      load();
    } catch (e) {
      fail(e, "Couldn’t delete that message.");
    } finally {
      setBusy(false);
    }
  }

  async function more() {
    if (!list?.more) return;
    try {
      const next = await studio.messages({ spam, before: list.messages.at(-1)?.id });
      setList({ ...next, messages: [...list.messages, ...next.messages] });
    } catch (e) {
      fail(e, "Couldn’t load more.");
    }
  }

  const shown = open && open.id === selected ? open : null;
  const reply = shown ? replyHref(shown) : null;

  return (
    <div className={s.inbox} data-open={selected !== null ? "" : undefined}>
      <section className={s.inboxList} aria-labelledby="inbox-title">
        <div className={s.inboxHead}>
          <h1 id="inbox-title" className={s.title}>Messages</h1>
          <div className={s.range} role="group" aria-label="Which messages">
            <button type="button" className={s.rangeBtn} aria-pressed={!spam} onClick={() => { setSpam(false); onSelect(null); }}>
              Inbox{list ? ` · ${list.counts.total}` : ""}
            </button>
            <button type="button" className={s.rangeBtn} aria-pressed={spam} onClick={() => { setSpam(true); onSelect(null); }}>
              Spam{list ? ` · ${list.counts.spam}` : ""}
            </button>
          </div>
        </div>
        {error && <p className={s.error} role="alert">{error}</p>}
        {!list && !error && <p className={s.muted} aria-busy="true">Loading…</p>}
        {list && list.messages.length === 0 && (
          <p className={s.muted}>{spam ? "Nothing in spam." : "No messages yet. When someone writes through the contact form, it lands here, even if the email copy fails."}</p>
        )}
        {list && list.messages.length > 0 && (
          <ul role="list" className={s.msgList}>
            {list.messages.map((m) => (
              <li key={m.id}>
                <a
                  href={`/write?view=messages&id=${m.id}`}
                  className={s.msgItem}
                  aria-current={shown?.id === m.id || undefined}
                  data-unread={!m.read || undefined}
                  onClick={(e) => { e.preventDefault(); onSelect(m.id); }}
                >
                  <span className={s.msgTop}>
                    <span className={s.msgName}>{!m.read && <span className={s.dot} aria-hidden="true" />}{m.name || m.email || "No name"}</span>
                    <span className={s.msgWhen}>{ago(m.createdAt)}</span>
                  </span>
                  <span className={s.msgPreview}>{m.preview}</span>
                  {!m.read && <span className="visually-hidden">Unread.</span>}
                </a>
              </li>
            ))}
          </ul>
        )}
        {list?.more && <button type="button" className="button" onClick={more}>Show older messages</button>}
      </section>

      <section className={s.reader} aria-label="Message">
        {shown ? (
          <article className={s.letter}>
            <button type="button" className={s.back} onClick={() => onSelect(null)}><span aria-hidden="true">←</span> All messages</button>
            <h2 ref={reader} tabIndex={-1} className={s.letterFrom}>{shown.name || "No name"}</h2>
            <p className={s.letterMeta}>
              {EMAIL.test(shown.email) ? <a href={`mailto:${shown.email}`}>{shown.email}</a> : <span>{shown.email}</span>}
              <span aria-hidden="true"> · </span>
              <time dateTime={shown.createdAt}>{when(shown.createdAt)}</time>
            </p>
            <p className={s.delivery} data-status={shown.status}>{shown.delivery}</p>
            <div className={s.letterBody}>{shown.message}</div>
            <div className={s.row}>
              {reply && <a className="button button--solid" href={reply}>Reply by email</a>}
              <button type="button" className="button" onClick={toggleRead}>{shown.read ? "Mark as unread" : "Mark as read"}</button>
              {!confirming && <button type="button" className={`button ${s.dangerBtn}`} onClick={() => setConfirming(true)}>Delete</button>}
            </div>
            {confirming && (
              <div className={s.confirm} role="alertdialog" aria-labelledby="del-q" aria-describedby="del-d">
                <p id="del-q"><b>Delete this message?</b></p>
                <p id="del-d" className={s.muted}>It is removed from the studio for good. The email copy in your mailbox, if any, stays.</p>
                <div className={s.row}>
                  <button type="button" className={`button ${s.dangerSolid}`} onClick={remove} disabled={busy} autoFocus>{busy ? "Deleting…" : "Delete for good"}</button>
                  <button type="button" className="button" onClick={() => setConfirming(false)}>Keep it</button>
                </div>
              </div>
            )}
          </article>
        ) : (
          <div className={s.readerEmpty}>
            <p className={s.muted} aria-busy={selected !== null || undefined}>{selected !== null ? "Opening…" : "Choose a message to read it."}</p>
          </div>
        )}
      </section>
      <p className="visually-hidden" role="status" aria-live="polite">{status}</p>
    </div>
  );
}
