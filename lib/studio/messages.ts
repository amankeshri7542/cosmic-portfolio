import "server-only";
import { sql } from "../db";

export const PAGE_SIZE = 50;

export type MessageStatus = "queued" | "sent" | "failed" | "spam";
export type MessageSummary = {
  id: number;
  name: string;
  email: string;
  preview: string;
  status: MessageStatus;
  delivery: string;
  read: boolean;
  createdAt: string;
};
export type Message = MessageSummary & { message: string; readAt: string | null };

type Row = { id: string | number; name: string | null; email: string | null; message: string | null; status: MessageStatus; error: string | null; read_at: Date | null; created_at: Date };

/** What happened to the email copy, in words. */
export function deliveryLabel(status: MessageStatus, error: string | null) {
  if (status === "spam") return "Filed as spam, not emailed";
  if (status === "sent") return "Emailed to you";
  if (status === "failed") return `Email failed${error ? `: ${error.slice(0, 160)}` : ""}`;
  if (error?.startsWith("held")) return "Not emailed: the hourly email limit was reached";
  return "Waiting to be emailed";
}

const summary = (r: Row): MessageSummary => ({
  id: Number(r.id),
  name: r.name ?? "",
  email: r.email ?? "",
  preview: (r.message ?? "").replace(/\s+/g, " ").slice(0, 140),
  status: r.status,
  delivery: deliveryLabel(r.status, r.error),
  read: r.read_at !== null,
  createdAt: r.created_at.toISOString(),
});

/** Newest first, PAGE_SIZE at a time (keyset on id). Spam is listed only when asked for. */
export async function listMessages({ before, spam = false }: { before?: number; spam?: boolean } = {}) {
  const rows = await sql()<Row[]>`
    SELECT id, name, email, left(message, 200) AS message, status, error, read_at, created_at
    FROM portfolio_contact_messages
    WHERE ${spam ? sql()`status = 'spam'` : sql()`status <> 'spam'`}
      ${before ? sql()`AND id < ${before}` : sql()``}
    ORDER BY id DESC
    LIMIT ${PAGE_SIZE + 1}`;
  const [counts] = await sql()<{ unread: number; total: number; spam: number }[]>`
    SELECT count(*) FILTER (WHERE read_at IS NULL AND status <> 'spam')::int AS unread,
           count(*) FILTER (WHERE status <> 'spam')::int AS total,
           count(*) FILTER (WHERE status = 'spam')::int AS spam
    FROM portfolio_contact_messages`;
  return { messages: rows.slice(0, PAGE_SIZE).map(summary), more: rows.length > PAGE_SIZE, counts };
}

export async function getMessage(id: number): Promise<Message | null> {
  const [r] = await sql()<Row[]>`SELECT id, name, email, message, status, error, read_at, created_at FROM portfolio_contact_messages WHERE id = ${id}`;
  return r ? { ...summary(r), message: r.message ?? "", readAt: r.read_at?.toISOString() ?? null } : null;
}

export async function setRead(id: number, read: boolean): Promise<boolean> {
  const res = read
    ? await sql()`UPDATE portfolio_contact_messages SET read_at = COALESCE(read_at, now()) WHERE id = ${id}`
    : await sql()`UPDATE portfolio_contact_messages SET read_at = NULL WHERE id = ${id}`;
  return res.count > 0;
}

export async function deleteMessage(id: number): Promise<boolean> {
  return (await sql()`DELETE FROM portfolio_contact_messages WHERE id = ${id}`).count > 0;
}

/** Message ids are positive integers that fit Postgres bigint; anything else is "not found". */
export function messageId(value: string): number | null {
  if (!/^[1-9][0-9]{0,15}$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
}
