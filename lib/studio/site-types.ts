// Shapes shared by the public site, the dashboard API and the dashboard client. No server imports here.

export const AVAILABILITY_STATES = ["open", "limited", "closed"] as const;
export type AvailabilityState = (typeof AVAILABILITY_STATES)[number];
export type Availability = { state: AvailabilityState; note: string };
export const MAX_NOTE = 120;

/** Today's wording, so nothing on the site changes until the owner edits it. */
export const DEFAULT_LINES: Record<AvailabilityState, string> = {
  open: "Open to select freelance projects.",
  limited: "Limited availability for new projects.",
  closed: "Not taking on new projects right now.",
};
export const DEFAULT_AVAILABILITY: Availability = { state: "open", note: "" };

export type ResumeFile = { url: string; pathname: string | null; bytes: number; name: string; uploadedAt: string };
export type SiteSettings = { availability: Availability; resume: ResumeFile | null };
export const DEFAULT_SETTINGS: SiteSettings = { availability: DEFAULT_AVAILABILITY, resume: null };

/** The sentence the home page shows for a setting (the note replaces the default line when present). */
export function availabilityLine(a: Availability) {
  return a.note.trim() || DEFAULT_LINES[a.state];
}

const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim();

/** Validates an availability value from storage or from a request. Returns null when it is not acceptable. */
export function parseAvailability(input: unknown): Availability | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const v = input as Record<string, unknown>;
  if (typeof v.state !== "string" || !(AVAILABILITY_STATES as readonly string[]).includes(v.state)) return null;
  const note = v.note === undefined || v.note === null ? "" : v.note;
  if (typeof note !== "string") return null;
  const clean = oneLine(note);
  if (clean.length > MAX_NOTE) return null;
  return { state: v.state as AvailabilityState, note: clean };
}

export function parseResume(input: unknown): ResumeFile | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const v = input as Record<string, unknown>;
  if (typeof v.url !== "string" || typeof v.bytes !== "number" || typeof v.uploadedAt !== "string") return null;
  return {
    url: v.url,
    pathname: typeof v.pathname === "string" ? v.pathname : null,
    bytes: v.bytes,
    name: typeof v.name === "string" ? v.name : "resume.pdf",
    uploadedAt: v.uploadedAt,
  };
}
