import { authorize } from "@/lib/editor/auth";
import { handle, json } from "@/lib/editor/http";
import { listMessages, messageId } from "@/lib/studio/messages";
import { requireStudio } from "@/lib/studio/guard";

export const GET = handle(async (request: Request) => {
  await authorize(request);
  await requireStudio();
  const params = new URL(request.url).searchParams;
  const before = params.get("before");
  return json(await listMessages({ before: before ? (messageId(before) ?? undefined) : undefined, spam: params.get("spam") === "1" }));
});
