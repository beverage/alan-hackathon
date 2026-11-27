import { db } from "@base/db";
import { Note } from "@base/shared";
import { ok } from "@/server/http.ts";
import { latestNote } from "@/server/notes.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok(Note.nullable(), await latestNote(db()));
}
