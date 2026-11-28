// Adding a friend in person: she types the 6 digits on her friend's profile (spec 3, check 7). One row per pair, so
// the friendship holds for both. Owner: game (spec 3).
import { today } from "@base/core";
import type { QuerySql, Sql } from "@base/db";
import type { CreateFriendship, Friendship } from "@base/shared";

export type Added = { friendship: Friendship; created: boolean } | "self" | null;

/** Null when either member is unknown (clinicians aren't friends); "self" for her own code. Twice returns the pair. */
export async function addFriend(sql: Sql, input: CreateFriendship): Promise<Added> {
  const [me] = await sql<{ id: string }[]>`select id from member where id = ${input.a} and role = 'member'`;
  const [other] =
    "code" in input
      ? await sql<{ id: string }[]>`select id from member where code = ${input.code} and role = 'member'`
      : await sql<{ id: string }[]>`select id from member where id = ${input.b} and role = 'member'`;
  if (!me || !other) return null;
  if (me.id === other.id) return "self";
  const [a, b] = [me.id, other.id].sort();
  const [made] = await sql<Friendship[]>`insert into friendship (a, b, since, source) values (${a}, ${b}, ${today()}, 'app')
    on conflict (a, b) do nothing returning a, b, since`;
  if (made) return { friendship: made, created: true };
  const [had] = await sql<Friendship[]>`select a, b, since from friendship where a = ${a} and b = ${b}`;
  return { friendship: had!, created: false };
}

/** Friends whose attendance the companion may use or disclose to this member right now. */
export const sharingFriends = (sql: QuerySql, memberId: string) => sql`
  select u.id, u.name from friendship fr
  join member fm on fm.id = case when fr.a = ${memberId} then fr.b else fr.a end
  join app_user u on u.id = fm.id
  where (fr.a = ${memberId} or fr.b = ${memberId}) and fm.sharing and not fm.incognito`;
