import { authorize } from "@/lib/editor/auth";
import { handle, json } from "@/lib/editor/http";
import { applyStudioSetup, setupStatus } from "@/lib/studio/setup";

export const GET = handle(async (request: Request) => {
  await authorize(request);
  return json({ setup: await setupStatus() });
});

/** Creates the studio tables (db/migrations/0002_studio.sql) and records the migration, like scripts/migrate.mjs. */
export const POST = handle(async (request: Request) => {
  await authorize(request, true);
  const { applied } = await applyStudioSetup();
  return json({ applied, setup: await setupStatus() });
});
