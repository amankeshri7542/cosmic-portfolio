import { recordHit } from "@/lib/studio/hits";

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });

/**
 * The visitor beacon. Answers 204 to everything — counted, ignored, malformed or failed — so it reveals
 * nothing and never shows an error page. See lib/studio/hits.ts for what is and is not counted.
 */
export async function POST(request: Request) {
  await recordHit(request);
  return done();
}

export function GET() {
  return done();
}
