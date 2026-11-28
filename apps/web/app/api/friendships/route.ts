// Adding a friend, by id or by the code on her friend's profile (spec 3, check 7). Owner: game (spec 3).
import { db } from "@base/db";
import { CreateFriendship, Friendship } from "@base/shared";
import { body, fail, ok } from "@/server/http.ts";
import { addFriend } from "@/server/move-together-friends.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input = await body(req, CreateFriendship);
  if (input instanceof Response) return input;
  const added = await addFriend(db(), input);
  if (added === "self") return fail(400, "that is your own code");
  if (!added) return fail(404, "code" in input ? "no member has that code" : `no member ${input.b}`);
  return ok(Friendship, added.friendship, { status: added.created ? 201 : 200 });
}
