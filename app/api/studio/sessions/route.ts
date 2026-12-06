import { authorize } from "@/lib/editor/auth";
import { handle, json } from "@/lib/editor/http";
import { sql } from "@/lib/db";

/** Signs out every other browser: deletes all editor sessions except this one. */
export const DELETE = handle(async (request: Request) => {
  const session = await authorize(request, true);
  const res = await sql()`DELETE FROM portfolio_editor_sessions WHERE token_hash <> ${session.tokenHash}`;
  return json({ signedOut: res.count });
});
