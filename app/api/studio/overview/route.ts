import { authorize } from "@/lib/editor/auth";
import { handle, json } from "@/lib/editor/http";
import { setupStatus } from "@/lib/studio/setup";
import { overview, parseRange } from "@/lib/studio/stats";

/** Everything the Overview shows, or the setup state when the studio tables do not exist yet. */
export const GET = handle(async (request: Request) => {
  await authorize(request);
  const setup = await setupStatus();
  if (!setup.ready) return json({ setup, data: null });
  const range = parseRange(new URL(request.url).searchParams.get("range"));
  return json({ setup, data: await overview(range) });
});
