// The working slice, server side: write a row, ask the model, read it back. Every feature copies this shape.
import { now, reply, type Provider } from "@base/core";
import type { Sql } from "@base/db";
import type { CreateNote, Note, User } from "@base/shared";

type Row = { id: string; user_id: string; text: string; reply: string | null; created_at: string };
const toNote = (r: Row): Note => ({ id: r.id, userId: r.user_id, text: r.text, reply: r.reply, createdAt: r.created_at });

export async function listUsers(sql: Sql): Promise<User[]> {
  return sql<User[]>`select id, name, role from app_user order by role, name`;
}

export async function createNote(sql: Sql, model: Provider, input: CreateNote): Promise<Note | null> {
  const [user] = await sql`select id from app_user where id = ${input.userId}`;
  if (!user) return null;
  const [row] = await sql<Row[]>`
    insert into note (user_id, text, created_at) values (${input.userId}, ${input.text}, ${now()}) returning *`;
  const answer = await reply(model, {
    task: "note.reply",
    instructions: "Reply to the note in one short, friendly sentence.",
    input: input.text,
    fallback: "Got it.",
  });
  const [updated] = await sql<Row[]>`update note set reply = ${answer.value} where id = ${row!.id} returning *`;
  return toNote(updated!);
}

export async function listNotes(sql: Sql, limit = 50): Promise<Note[]> {
  return (await sql<Row[]>`select * from note order by seq desc limit ${limit}`).map(toNote);
}

export async function latestNote(sql: Sql): Promise<Note | null> {
  return (await listNotes(sql, 1))[0] ?? null;
}
