import { authorize } from "@/lib/editor/auth";
import { badRequest, handle, json, notFound, readJson } from "@/lib/editor/http";
import { deleteMessage, getMessage, messageId, setRead } from "@/lib/studio/messages";
import { requireStudio } from "@/lib/studio/guard";

type Ctx = { params: Promise<{ id: string }> };

async function idFrom(ctx: Ctx) {
  const id = messageId((await ctx.params).id);
  if (id === null) throw notFound("Message not found.");
  return id;
}

export const GET = handle(async (request: Request, ctx: Ctx) => {
  await authorize(request);
  await requireStudio();
  const id = await idFrom(ctx);
  const message = await getMessage(id);
  if (!message) throw notFound("Message not found.");
  return json({ message });
});

export const PATCH = handle(async (request: Request, ctx: Ctx) => {
  await authorize(request, true);
  await requireStudio();
  const id = await idFrom(ctx);
  const body = await readJson(request, 1_000);
  if (typeof body.read !== "boolean") throw badRequest("read must be true or false.", "invalid_body");
  if (!(await setRead(id, body.read))) throw notFound("Message not found.");
  return json({ message: await getMessage(id) });
});

export const DELETE = handle(async (request: Request, ctx: Ctx) => {
  await authorize(request, true);
  await requireStudio();
  const id = await idFrom(ctx);
  if (!(await deleteMessage(id))) throw notFound("Message not found.");
  return json({ ok: true });
});
