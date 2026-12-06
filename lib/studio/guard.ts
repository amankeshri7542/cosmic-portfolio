import "server-only";
import { ApiError } from "../editor/http";
import { studioReady } from "./setup";

/** For dashboard routes that need the studio tables: a clear 409 until setup has run. */
export async function requireStudio() {
  if (!(await studioReady())) throw new ApiError(409, "setup_required", "Finish setup on the Overview first.");
}
