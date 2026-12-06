import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { hasDatabase, sql } from "../db";
import { ApiError } from "../editor/http";
import { isAllowedMediaUrl, LOCAL_DIR, LOCAL_URL, mediaDriver } from "../editor/media";
import { studioReady } from "./setup";
import { DEFAULT_SETTINGS, parseAvailability, parseResume, type Availability, type ResumeFile, type SiteSettings } from "./site-types";

export const SETTINGS_TAG = "site-settings";
/** Vercel caps a function's request body at 4.5 MB; leave room for the multipart envelope. */
export const MAX_RESUME_BYTES = 4 * 1024 * 1024;

async function readSettings(): Promise<SiteSettings | null> {
  if (!hasDatabase() || !(await studioReady())) return null;
  const rows = await sql()<{ key: string; value: unknown }[]>`SELECT key, value FROM portfolio_settings WHERE key IN ('availability', 'resume')`;
  const get = (k: string) => rows.find((r) => r.key === k)?.value;
  return {
    availability: parseAvailability(get("availability")) ?? DEFAULT_SETTINGS.availability,
    resume: parseResume(get("resume")),
  };
}

/**
 * What the public site reads. Cached and tagged; every save revalidates the tag. Until setup is done (or when the
 * database is unreachable) it returns today's defaults, so the feature is simply off.
 */
export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  try {
    const settings = await readSettings();
    if (settings) {
      cacheLife("days");
      return settings;
    }
  } catch {
    // fall through to the defaults, and look again soon
  }
  cacheLife("minutes");
  return DEFAULT_SETTINGS;
}

/** The dashboard's uncached read. */
export async function readSettingsFresh(): Promise<SiteSettings> {
  return (await readSettings()) ?? DEFAULT_SETTINGS;
}

async function put(key: string, value: unknown) {
  await sql()`
    INSERT INTO portfolio_settings (key, value, updated_at) VALUES (${key}, ${sql().json(value as never)}, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
  revalidateTag(SETTINGS_TAG, { expire: 0 });
}

export async function saveAvailability(value: Availability) {
  await put("availability", value);
  return value;
}

/* ---------- résumé PDF ---------- */

const isPdf = (bytes: Buffer) => bytes.length >= 5 && bytes.subarray(0, 5).toString("latin1") === "%PDF-";

export function validateResume(bytes: Buffer) {
  if (bytes.length === 0) throw new ApiError(422, "empty_file", "That file is empty.");
  if (bytes.length > MAX_RESUME_BYTES) throw new ApiError(413, "payload_too_large", "The PDF must be 4 MB or smaller.");
  if (!isPdf(bytes)) throw new ApiError(422, "not_a_pdf", "That file is not a PDF.");
}

const resumePrefix = () => (process.env.NODE_ENV === "production" ? "resume/" : "dev/resume/");
const safeName = (name: string) => (name.toLowerCase().replace(/\.pdf$/i, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "resume") + ".pdf";

async function storeFile(bytes: Buffer, name: string): Promise<{ url: string; pathname: string }> {
  const driver = mediaDriver();
  if (driver === "blob") {
    const { put: putBlob } = await import("@vercel/blob");
    const blob = await putBlob(`${resumePrefix()}${name}`, bytes, { access: "public", contentType: "application/pdf", addRandomSuffix: true, cacheControlMaxAge: 3600 });
    return { url: blob.url, pathname: blob.pathname };
  }
  if (driver === "local") {
    const file = `resume-${randomBytes(6).toString("hex")}.pdf`;
    await mkdir(LOCAL_DIR, { recursive: true });
    await writeFile(path.join(LOCAL_DIR, file), bytes);
    return { url: LOCAL_URL + file, pathname: `uploads-dev/${file}` };
  }
  throw new ApiError(503, "storage_unavailable", "File storage is not configured on this server.");
}

async function removeFile(file: ResumeFile) {
  try {
    if (file.url.startsWith(LOCAL_URL)) {
      const target = path.join(LOCAL_DIR, file.url.slice(LOCAL_URL.length));
      if (target.startsWith(LOCAL_DIR + path.sep)) await unlink(target);
    } else if (isAllowedMediaUrl(file.url) && mediaDriver() === "blob") {
      const { del } = await import("@vercel/blob");
      await del(file.url);
    }
  } catch {
    // An orphaned old file is harmless; the setting is what the site follows.
  }
}

/** Stores a new résumé PDF, points the site at it, then deletes the previous file. */
export async function replaceResume(bytes: Buffer, originalName: string): Promise<ResumeFile> {
  validateResume(bytes);
  const previous = (await readSettingsFresh()).resume;
  const stored = await storeFile(bytes, safeName(originalName));
  const resume: ResumeFile = { ...stored, bytes: bytes.length, name: safeName(originalName), uploadedAt: new Date().toISOString() };
  await put("resume", resume);
  if (previous && previous.url !== resume.url) await removeFile(previous);
  return resume;
}

export async function removeResume(): Promise<boolean> {
  const previous = (await readSettingsFresh()).resume;
  if (!previous) return false;
  await sql()`DELETE FROM portfolio_settings WHERE key = 'resume'`;
  revalidateTag(SETTINGS_TAG, { expire: 0 });
  await removeFile(previous);
  return true;
}

/** The address /resume.pdf redirects to, or null. Only ever one of this site's own storage URLs. */
export async function resumeUrl(): Promise<string | null> {
  const { resume } = await getSiteSettings();
  return resume && isAllowedMediaUrl(resume.url) ? resume.url : null;
}
