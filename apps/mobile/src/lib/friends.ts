// A friend's 6-digit code: typed on Profile, read from their QR on Scan, or carried by the link their QR opens the app
// with (spec 3, check 7, and the check-in of decision 2026-11-28-1435).
import Constants from "expo-constants";
import { ApiCallError } from "@base/shared";
import { api } from "./api.ts";
import { last } from "./move-together.ts";

/** This build's link scheme (app.config.ts). A QR that carries it opens this app from the iPhone camera. */
export const SCHEME = String(Constants.expoConfig?.scheme);

/** A friend's code reached this phone. Checks you both in when a session you both booked is open now, and otherwise
 *  adds them as a friend. Returns the sentence to show, or null once checked in (the caller goes to /together). */
export async function meetFriend(memberId: string, code: string): Promise<string | null> {
  // The camera's link brings the app back from the background, and iOS drops the first request on the connection it
  // kept from before ("the network connection was lost"): a request that never got an answer is sent once more.
  for (let attempt = 0; ; attempt++) {
    try {
      last.checkIn = await api().checkIn({ memberId, method: "friend", code });
      return null;
    } catch (e) {
      // 409: no session you both booked is open now, so the code adds a friend instead.
      if (e instanceof ApiCallError && e.status === 409) break;
      if (e instanceof ApiCallError || attempt > 0) return (e as Error).message;
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  return (await addFriendByCode(memberId, code)).said;
}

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
