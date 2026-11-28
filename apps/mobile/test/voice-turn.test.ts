import type { SayResult } from "@base/shared";
import { expect, it, vi } from "vitest";
import { playVoiceReply, spokenChoice } from "../src/lib/voice-turn.ts";

const reply: SayResult = { message: "A new reply.", level: "carry_on", help: ["Its own help."], actions: [], voiceTicket: "new-ticket" };
function callbacks() {
  return {
    request: vi.fn(async () => reply), show: vi.fn(),
    synthesize: vi.fn(async () => new Uint8Array([1, 2])),
    prepareOutput: vi.fn(async () => {}), play: vi.fn(), failed: vi.fn(),
  };
}

it("shows and plays exactly the current reply and uses the corresponding voice ticket", async () => {
  const work = callbacks();
  await playVoiceReply(new AbortController().signal, work);
  expect(work.show).toHaveBeenCalledExactlyOnceWith(reply, "A new reply. Its own help.");
  expect(work.synthesize).toHaveBeenCalledExactlyOnceWith("A new reply. Its own help.", "new-ticket");
  expect(work.play).toHaveBeenCalledExactlyOnceWith(new Uint8Array([1, 2]));
});

it("ignores a reply that arrives after voice closes, even when another conversation has resumed", async () => {
  const old = callbacks(), current = callbacks();
  const delayed = Promise.withResolvers<SayResult>();
  old.request.mockReturnValue(delayed.promise);
  const owner = new AbortController();
  const pending = playVoiceReply(owner.signal, old);
  owner.abort();
  await playVoiceReply(new AbortController().signal, current);
  delayed.resolve({ ...reply, message: "Earlier conversation" });
  await pending;
  expect(old.show).not.toHaveBeenCalled();
  expect(old.synthesize).not.toHaveBeenCalled();
  expect(old.play).not.toHaveBeenCalled();
  expect(current.play).toHaveBeenCalledTimes(1);
});

it("discards synthesized audio and delayed errors after interruption", async () => {
  for (const fail of [false, true]) {
    const work = callbacks(), owner = new AbortController();
    const delayed = Promise.withResolvers<Uint8Array<ArrayBuffer>>();
    work.synthesize.mockReturnValue(delayed.promise);
    const pending = playVoiceReply(owner.signal, work);
    await vi.waitFor(() => expect(work.show).toHaveBeenCalledTimes(1));
    owner.abort();
    if (fail) delayed.reject(new Error("old audio failed"));
    else delayed.resolve(new Uint8Array([0]));
    await pending;
    expect(work.play).not.toHaveBeenCalled();
    expect(work.prepareOutput).not.toHaveBeenCalled();
    expect(work.failed).not.toHaveBeenCalled();
  }
});

const proposal = [{ id: "yes", label: "Yes" }, { id: "not_this_one", label: "Not this one" }, { id: "not_now", label: "Not now" }];
const after = [{ id: "loved_it", label: "Loved it" }, { id: "fine", label: "It was fine" }, { id: "not_for_me", label: "Not for me" }];
it("picks the card choice she names out loud, and none when it is unclear", () => {
  expect(spokenChoice("Yes, please!", proposal)?.id).toBe("yes");
  expect(spokenChoice("not now", proposal)?.id).toBe("not_now");
  expect(spokenChoice("No, not this one.", proposal)?.id).toBe("not_this_one");
  expect(spokenChoice("fine", after)?.id).toBe("fine");
  expect(spokenChoice("I loved it but my knee hurt", after)?.id).toBe("loved_it");
  expect(spokenChoice("yes every week", [{ id: "yes", label: "Yes, every week" }, { id: "not_now", label: "Not now" }])?.id).toBe("yes");
  expect(spokenChoice("Yeah, go on then", proposal)?.id).toBe("yes");
  expect(spokenChoice("Okay.", proposal)?.id).toBe("yes");
  expect(spokenChoice("No thanks", proposal)?.id).toBe("not_now");
  expect(spokenChoice("sure", after)).toBeNull();
  expect(spokenChoice("Love it, back hurts", after, true)?.id).toBe("loved_it");
  expect(spokenChoice("love that back hurts", after, true)?.id).toBe("loved_it");
  expect(spokenChoice("back hurts", after, true)).toBeNull();
  expect(spokenChoice("love it", after)).toBeNull();
  expect(spokenChoice("not", proposal)).toBeNull();
  expect(spokenChoice("yesterday was hard", proposal)).toBeNull();
  expect(spokenChoice("what time is yoga", proposal)).toBeNull();
  expect(spokenChoice("", proposal)).toBeNull();
});
