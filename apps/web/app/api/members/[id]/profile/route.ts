// Profile — owner: game (spec 3, check 6). Every number is computed; without a database, fixtures/profile.json.
import { db, isConfigured } from "@base/db";
import { Profile } from "@base/shared";
import { fail, fixture, ok } from "@/server/http.ts";
import { profile } from "@/server/move-together-profile.ts";
import data from "@packs/move-together/fixtures/profile.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!isConfigured()) return fixture(Profile, data);
  const { id } = await ctx.params;
  const p = await profile(db(), id);
  return p ? ok(Profile, p) : fail(404, `no member ${id}`);
}
