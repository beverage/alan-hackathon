// The shared types: one Zod schema per record and per request. Server, web pages and the phone app all import these.
// Packs add their own schemas next to these (in their own file), never by editing the base ones.
import { z } from "zod";

export const Id = z.string().min(1);

export const User = z.object({
  id: Id,
  name: z.string(),
  role: z.enum(["member", "staff"]),
});
export type User = z.infer<typeof User>;

// The working slice: a note goes in, the model replies, every screen sees it.
export const Note = z.object({
  id: Id,
  userId: Id,
  text: z.string(),
  reply: z.string().nullable(),
  createdAt: z.string(), // wall clock, "YYYY-MM-DDTHH:mm:ss", no time zone
});
export type Note = z.infer<typeof Note>;

export const CreateNote = z.object({
  userId: Id,
  text: z.string().trim().min(1).max(500),
});
export type CreateNote = z.infer<typeof CreateNote>;

export const Health = z.object({
  ok: z.boolean(),
  db: z.enum(["ok", "down", "not-configured"]),
  model: z.string(),
  now: z.string(),
  commit: z.string(),
});
export type Health = z.infer<typeof Health>;

export const AudioUploaded = z.object({ bytes: z.number(), mimeType: z.string() });

export const ApiError = z.object({ error: z.string(), issues: z.unknown().optional() });
