import { connection } from "next/server";
import { resumeUrl } from "@/lib/studio/settings";

/**
 * A stable address for the current résumé PDF: a temporary redirect to the uploaded file, or 404 when there is
 * none (including before the studio is set up). The target is always one of this site's own storage URLs.
 */
export async function GET() {
  await connection();
  const url = await resumeUrl().catch(() => null);
  if (!url) {
    return new Response("No résumé PDF has been uploaded. The résumé is at /resume.\n", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
    });
  }
  return new Response(null, {
    status: 307,
    headers: { Location: url, "Cache-Control": "no-store" },
  });
}
