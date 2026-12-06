const LOCALE = "en-IN";

export const num = (n: number) => n.toLocaleString(LOCALE);

/** "6 Dec" for a stored YYYY-MM-DD day (a calendar date in India time), shown as that date with no zone shift. */
export const shortDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(LOCALE, { day: "numeric", month: "short", timeZone: "UTC" });
export const longDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(LOCALE, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "6 Dec, 14:05" in the reader's own time zone. */
export const when = (iso: string) => new Date(iso).toLocaleString(LOCALE, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** "just now", "5 min ago", "3 h ago", "yesterday", then a date. */
export function ago(iso: string, now = Date.now()) {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172_800) return "yesterday";
  return new Date(iso).toLocaleDateString(LOCALE, { day: "numeric", month: "short" });
}

export const bytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

let regions: Intl.DisplayNames | null = null;
export function countryName(code: string) {
  if (!code) return "Unknown";
  try {
    regions ??= new Intl.DisplayNames([LOCALE], { type: "region" });
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
}

export const deviceName = (d: string) => ({ mobile: "Phone", tablet: "Tablet", desktop: "Computer" })[d] ?? d;

/** Clean axis ticks: 0 and up to three round steps that cover `max`. */
export function ticks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((x) => x >= raw) ?? 10 * pow;
  const s = Math.max(1, step);
  const out = [];
  for (let v = 0; v <= max + s - 1e-9 && out.length < 6; v += s) out.push(v);
  return out;
}
