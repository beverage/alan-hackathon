import { db } from "@base/db";
import { CreateNote, Note } from "@base/shared";
import { z } from "zod";
import { body, fail, ok } from "@/server/http.ts";
import { provider } from "@/server/model.ts";
import { createNote, listNotes } from "@/server/notes.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok(z.array(Note), await listNotes(db()));
}

export async function POST(req: Request) {
  const input = await body(req, CreateNote);
  if (input instanceof Response) return input;
  const note = await createNote(db(), provider(), input);
  return note ? ok(Note, note, { status: 201 }) : fail(404, `no user "${input.userId}"`);
}
