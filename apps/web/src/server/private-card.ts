// The phone renders these with existing moment shapes; their contents stay on member surfaces.
import { isWearableCheck } from "./wearable-check-in.ts";
export const isMorningAgenda = (id: string) => id.startsWith("morning-agenda/");
export const isMemberOnlyCard = (id: string) => isMorningAgenda(id) || isWearableCheck(id);
