import { db } from "@base/db";
import { User } from "@base/shared";
import { z } from "zod";
import { ok } from "@/server/http.ts";
import { listUsers } from "@/server/notes.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok(z.array(User), await listUsers(db()));
}
