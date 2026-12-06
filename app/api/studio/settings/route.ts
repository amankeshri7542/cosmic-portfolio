import { authorize } from "@/lib/editor/auth";
import { badRequest, handle, json, readJson } from "@/lib/editor/http";
import { mediaDriver } from "@/lib/editor/media";
import { requireStudio } from "@/lib/studio/guard";
import { MAX_RESUME_BYTES, readSettingsFresh, saveAvailability } from "@/lib/studio/settings";
import { setupStatus } from "@/lib/studio/setup";
import { parseAvailability } from "@/lib/studio/site-types";

/** Plain facts about this deployment. Nothing secret: no keys, no hosts, only whether things are configured. */
function siteStatus() {
  const sha = process.env.BUILD_SHA ?? "local";
  return {
    version: sha === "local" ? "local" : sha.slice(0, 7),
    builtAt: process.env.BUILD_TIME ?? null,
    storage: mediaDriver(),
    email: process.env.CONTACT_TRANSPORT === "log" ? "log" : process.env.EMAIL_USER && process.env.EMAIL_PASS ? "on" : "off",
    maxResumeBytes: MAX_RESUME_BYTES,
  };
}

export const GET = handle(async (request: Request) => {
  await authorize(request);
  const setup = await setupStatus();
  return json({ setup, status: siteStatus(), settings: setup.ready ? await readSettingsFresh() : null });
});

export const PUT = handle(async (request: Request) => {
  await authorize(request, true);
  await requireStudio();
  const body = await readJson(request, 2_000);
  const availability = parseAvailability(body.availability);
  if (!availability) throw badRequest("Choose open, limited or closed, with a note of at most 120 characters.", "invalid_body");
  return json({ availability: await saveAvailability(availability) });
});
