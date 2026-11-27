// Receives the phone's hold-to-talk recording. The base only measures it; a pack decides what to do with audio
// (transcribe, store, pass to the model).
import { AudioUploaded } from "@base/shared";
import { fail, ok } from "@/server/http.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof Blob)) return fail(400, 'expected a multipart field named "audio"');
  return ok(AudioUploaded, { bytes: file.size, mimeType: file.type || "application/octet-stream" });
}
