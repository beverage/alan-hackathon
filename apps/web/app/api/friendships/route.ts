// STUB: returns fixtures/friendship.json — owner: game (spec 3)
import { CreateFriendship, Friendship } from "@base/shared";
import { body, fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/friendship.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input = await body(req, CreateFriendship);
  if (input instanceof Response) return input;
  const [a, b] = [input.a, input.b].sort();
  return fixture(Friendship, { ...data, a, b }, { status: 201 });
}
