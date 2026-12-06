import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { STUDIO_MIGRATION, STUDIO_SQL } from "@/lib/studio/schema";

describe("studio schema", () => {
  it("the SQL the dashboard runs is byte for byte the migration file", async () => {
    const file = await readFile(new URL(`../../db/migrations/${STUDIO_MIGRATION}`, import.meta.url));
    expect(Buffer.from(STUDIO_SQL, "utf8").equals(file)).toBe(true);
  });

  it("is additive only", () => {
    expect(STUDIO_SQL).not.toMatch(/\b(DROP|TRUNCATE|DELETE|RENAME)\b/i);
    for (const stmt of STUDIO_SQL.match(/^(CREATE|ALTER)[^;]*;/gim) ?? []) expect(stmt).toMatch(/IF NOT EXISTS/i);
  });
});
