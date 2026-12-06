// The studio's door to the server. Same error contract as the desk (../api.ts).
import type { Availability, ResumeFile, SiteSettings } from "@/lib/studio/site-types";
import { ApiError } from "../api";

export { ApiError };

export type Setup = { database: boolean; ready: boolean; recorded: boolean; migration: string };
export type Ranked = { key: string; visitors: number; views: number };
export type DayPoint = { day: string; visitors: number; views: number };
export type Totals = { visitors: number; views: number };
export type OverviewData = {
  today: string;
  range: 7 | 30 | 90;
  totals: { today: Totals; week: Totals; month: Totals };
  daily: DayPoint[];
  pages: Ranked[];
  referrers: Ranked[];
  countries: Ranked[];
  devices: Ranked[];
  events: { name: string; count: number; visitors: number }[];
  kiteRides: number;
  messages: { unread: number; total: number; latest: { id: number; name: string; preview: string; createdAt: string }[] };
  posts: { drafts: number; published: number };
};
export type MessageSummary = { id: number; name: string; email: string; preview: string; status: string; delivery: string; read: boolean; createdAt: string };
export type Message = MessageSummary & { message: string; readAt: string | null };
export type MessageList = { messages: MessageSummary[]; more: boolean; counts: { unread: number; total: number; spam: number } };
export type SiteStatus = { version: string; builtAt: string | null; storage: "blob" | "local" | "none"; email: "on" | "log" | "off"; maxResumeBytes: number };

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json", ...init.headers } : init.headers,
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new ApiError(res.status, String(data.error ?? res.status), String(data.message ?? fallback(res.status)), data);
  return data as T;
}

function fallback(status: number) {
  if (status === 401) return "Your session ended. Sign in again.";
  if (status === 413) return "That file is too large.";
  if (status >= 500) return "The server couldn’t do that just now. Try again shortly.";
  return "That didn’t work.";
}

const enc = encodeURIComponent;

export const studio = {
  overview: (range: number) => call<{ setup: Setup; data: OverviewData | null }>(`/api/studio/overview?range=${range}`),
  finishSetup: () => call<{ applied: boolean; setup: Setup }>("/api/studio/setup", { method: "POST", body: "{}" }),

  messages: (opts: { spam?: boolean; before?: number } = {}) =>
    call<MessageList>(`/api/studio/messages?${new URLSearchParams({ ...(opts.spam ? { spam: "1" } : {}), ...(opts.before ? { before: String(opts.before) } : {}) })}`),
  message: (id: number) => call<{ message: Message }>(`/api/studio/messages/${enc(String(id))}`).then((d) => d.message),
  markRead: (id: number, read: boolean) => call<{ message: Message }>(`/api/studio/messages/${enc(String(id))}`, { method: "PATCH", body: JSON.stringify({ read }) }).then((d) => d.message),
  deleteMessage: (id: number) => call<{ ok: boolean }>(`/api/studio/messages/${enc(String(id))}`, { method: "DELETE" }),

  settings: () => call<{ setup: Setup; status: SiteStatus; settings: SiteSettings | null }>("/api/studio/settings"),
  saveAvailability: (availability: Availability) => call<{ availability: Availability }>("/api/studio/settings", { method: "PUT", body: JSON.stringify({ availability }) }).then((d) => d.availability),
  uploadResume: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return call<{ resume: ResumeFile }>("/api/studio/resume", { method: "POST", body: form }).then((d) => d.resume);
  },
  removeResume: () => call<{ removed: boolean }>("/api/studio/resume", { method: "DELETE" }),
  signOutOthers: () => call<{ signedOut: number }>("/api/studio/sessions", { method: "DELETE" }),
};
