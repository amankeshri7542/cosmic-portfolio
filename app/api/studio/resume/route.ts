import { authorize } from "@/lib/editor/auth";
import { ApiError, badRequest, handle, json } from "@/lib/editor/http";
import { requireStudio } from "@/lib/studio/guard";
import { MAX_RESUME_BYTES, removeResume, replaceResume } from "@/lib/studio/settings";

/** Upload a résumé PDF (multipart, field "file"). Replaces the previous one. */
export const POST = handle(async (request: Request) => {
  await authorize(request, true);
  await requireStudio();
  if (!/^multipart\/form-data\b/i.test(request.headers.get("content-type") ?? "")) throw new ApiError(415, "unsupported_media_type", "Send multipart/form-data with a file field.");
  const declared = Number(request.headers.get("content-length"));
  if (!Number.isFinite(declared) || declared <= 0) throw new ApiError(411, "length_required", "The upload needs a Content-Length.");
  if (declared > MAX_RESUME_BYTES + 64_000) throw new ApiError(413, "payload_too_large", "The PDF must be 4 MB or smaller.");
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw badRequest("Attach a PDF as the file field.", "invalid_body");
  if (file.size > MAX_RESUME_BYTES) throw new ApiError(413, "payload_too_large", "The PDF must be 4 MB or smaller.");
  const resume = await replaceResume(Buffer.from(await file.arrayBuffer()), file.name);
  return json({ resume }, 201);
});

export const DELETE = handle(async (request: Request) => {
  await authorize(request, true);
  await requireStudio();
  return json({ removed: await removeResume() });
});
