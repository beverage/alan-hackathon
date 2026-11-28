// STUB: echoes the pause it was given, as fixtures/pause.json does — owner: game (spec 4)
import { CreatePause, Pause } from "@base/shared";
import { body, fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/pause.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input = await body(req, CreatePause);
  if (input instanceof Response) return input;
  return fixture(Pause, { ...data, ...input, setBy: "member" }, { status: 201 });
}
