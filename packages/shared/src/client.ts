// One typed client for the web pages and the phone app. Every response is checked against its schema,
// so a server that drifts from the contract fails loudly on the client instead of rendering nonsense.
import { z } from "zod";
import { AudioUploaded, CreateNote, Health, Note, User } from "./schemas.ts";

export class ApiCallError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function createClient(baseUrl: string, fetchFn: typeof fetch = fetch) {
  const root = baseUrl.replace(/\/$/, "");

  async function call<T>(schema: z.ZodType<T>, path: string, init?: RequestInit): Promise<T> {
    const res = await fetchFn(root + path, init);
    const body: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const message = (body as { error?: string } | null)?.error ?? res.statusText;
      throw new ApiCallError(res.status, message);
    }
    return schema.parse(body);
  }

  const json = (method: string, data: unknown): RequestInit => ({
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });

  return {
    health: () => call(Health, "/api/health"),
    users: () => call(z.array(User), "/api/users"),
    notes: () => call(z.array(Note), "/api/notes"),
    latestNote: () => call(Note.nullable(), "/api/notes/latest"),
    createNote: async (input: CreateNote) => call(Note, "/api/notes", json("POST", CreateNote.parse(input))),
    uploadAudio: (form: FormData) => call(AudioUploaded, "/api/audio", { method: "POST", body: form }),
  };
}

export type Client = ReturnType<typeof createClient>;
