import { expect, it } from "vitest";
import type { Provider } from "@base/core";
import { readChoice } from "../src/server/move-together-ai.ts";

const choices = [{ id: "loved_it", label: "Loved it" }, { id: "fine", label: "It was fine" }, { id: "not_for_me", label: "Not for me" }];
const says = (text: string): Provider => ({ name: "fake", generate: async () => text });

it("readChoice keeps only a choice that was offered, and null when the model fails or says none", async () => {
  const input = { text: "that was great, back hurts", choices };
  expect(await readChoice(says('{"choice":"loved_it"}'), input)).toBe("loved_it");
  expect(await readChoice(says('{"choice":"book_everything"}'), input)).toBeNull();
  expect(await readChoice(says('{"choice":null}'), input)).toBeNull();
  expect(await readChoice({ name: "down", generate: async () => { throw new Error("down"); } }, input)).toBeNull();
});
