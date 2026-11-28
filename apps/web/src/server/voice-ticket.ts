import { createHmac, timingSafeEqual } from "node:crypto";

const lifetime = 60_000;

function signature(key: string, expires: string, text: string) {
  return createHmac("sha256", key).update("companion-voice\n" + expires + "\n" + text).digest("hex");
}

export function voiceTicket(key: string, text: string) {
  const expires = String(Date.now() + lifetime);
  return expires + "." + signature(key, expires, text);
}

export function validVoiceTicket(key: string, text: string, ticket: string) {
  const match = /^(\d{13})\.([0-9a-f]{64})$/.exec(ticket);
  if (!match || Number(match[1]) <= Date.now()) return false;
  return timingSafeEqual(Buffer.from(match[2]!), Buffer.from(signature(key, match[1]!, text)));
}
