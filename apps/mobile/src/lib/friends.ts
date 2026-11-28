// Adding a friend by their 6-digit code, typed on Profile or read from their QR on Scan (spec 3, check 7).
import { ApiCallError } from "@base/shared";
import { api } from "./api.ts";

/** Adds the friendship and returns the sentence to show, whether it worked or not. */
export async function addFriendByCode(memberId: string, code: string): Promise<{ ok: boolean; said: string }> {
  try {
    const f = await api().createFriendship({ a: memberId, code });
    const friendId = f.a === memberId ? f.b : f.a;
    const name = (await api().users()).find((u) => u.id === friendId)?.name ?? "your friend";
    return { ok: true, said: `You and ${name} are friends now.` };
  } catch (e) {
    const status = e instanceof ApiCallError ? e.status : 0;
    const said =
      status === 404
        ? "No one has that code. Check the six digits."
        : status === 400
          ? "That's your own code."
          : `That didn't go through. Try again in a moment. (${(e as Error).message})`;
    return { ok: false, said };
  }
}
