// Which of an open card's choices her spoken or typed words mean — owner: ai. One model call through extract, then a
// plain-code check that the id was offered. It changes nothing: the phone then answers the card through /answers.
import { PickChoice, PickedChoice } from "@base/shared";
import { body, ok } from "@/server/http.ts";
import { provider } from "@/server/model.ts";
import { readChoice } from "@/server/move-together-ai.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input = await body(req, PickChoice);
  if (input instanceof Response) return input;
  return ok(PickedChoice, { choice: await readChoice(provider(), input) });
}
