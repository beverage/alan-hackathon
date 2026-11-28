import type { User } from "@base/shared";

// Base-slice accounts exist for the notes demo. They have no Move Together member profile.
const placeholders = new Set(["u1", "u2", "u3"]);
export const isPlaceholderMember = (u: User) => u.role === "member" && placeholders.has(u.id);

const featured = ["sophie", "marc", "lea"];
export function selectableProfiles(users: User[]) {
  const visible = users.filter(u => !isPlaceholderMember(u));
  return [...featured.flatMap(id => visible.filter(u => u.id === id)), ...visible.filter(u => !featured.includes(u.id))];
}
