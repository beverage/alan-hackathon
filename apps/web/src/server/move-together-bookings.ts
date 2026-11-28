// Bookings (spec 3, check 2): a member books a session and sees who's going, the Berries she can expect, the price and
// who will see it. The companion books through createBooking too. Invitations (shouldNotify) are not sent from here yet.
import { now } from "@base/core";
import type { Sql } from "@base/db";
import type { BookingCreated, CreateBooking } from "@base/shared";
import { quote, weekOf } from "./move-together-game.ts";
import { say } from "./move-together-words.ts";

export type BookingOutcome = { created: boolean; result: BookingCreated } | { status: 404 | 409; error: string };

const names = (list: string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(list);

export async function createBooking(sql: Sql, input: CreateBooking): Promise<BookingOutcome> {
  const { memberId, sessionId } = input;
  return sql.begin(async (tx) => {
    const [me] = await tx<{ sharing: boolean; incognito: boolean }[]>`
      select sharing, incognito from member where id = ${memberId}`;
    if (!me) return { status: 404, error: `no member "${memberId}"` } as const;
    const [s] = await tx<{ date: string; start: string; price_eur: string; spots_left: number }[]>`
      select date, start, price_eur, spots_left from session_instance where id = ${sessionId}`;
    if (!s) return { status: 404, error: `no session "${sessionId}"` } as const;

    const id = `bk-${memberId}-${sessionId}`;
    const [existing] = await tx<{ created_at: string; source: "app" | "history" }[]>`
      select created_at, source from booking where member_id = ${memberId} and session_id = ${sessionId}`;
    if (!existing) {
      if (`${s.date}T${s.start}:00` <= now()) return { status: 409, error: say("sessionStarted") } as const;
      // Atomic: two members taking the last spot can't both get it.
      const [taken] = await tx`
        update session_instance set spots_left = spots_left - 1 where id = ${sessionId} and spots_left > 0 returning id`;
      if (!taken) return { status: 409, error: say("sessionFull") } as const;
      await tx`insert into booking (id, member_id, session_id, created_at, source)
        values (${id}, ${memberId}, ${sessionId}, ${now()}, 'app')`;
    }

    // Her friends: who's booked on this session (only those who share), and their pair multiplier with her.
    const friends = await tx<{ name: string; going: boolean; shares: boolean; multiplier: string | null }[]>`
      select u.name,
             exists (select 1 from booking b where b.member_id = fm.id and b.session_id = ${sessionId}) as going,
             fm.sharing and not fm.incognito as shares,
             p.multiplier
      from friendship f
      join member fm on fm.id = case when f.a = ${memberId} then f.b else f.a end
      join app_user u on u.id = fm.id
      left join pair_streak p on p.a = f.a and p.b = f.b
      where ${memberId} in (f.a, f.b)
      order by u.name`;
    const going = friends.filter((f) => f.going && f.shares);

    const { monday, sunday } = weekOf(s.date);
    const [plan] = await tx<{ weekly_dose: number }[]>`
      select weekly_dose from plan where member_id = ${memberId} and status = 'approved'`;
    const [week] = await tx<{ n: number }[]>`
      select count(*)::int as n from booking b join session_instance si on si.id = b.session_id
      where b.member_id = ${memberId} and si.date between ${monday} and ${sunday}`;
    const beyondDose = !!plan && week!.n > plan.weekly_dose;

    const price = Number(s.price_eur);
    const seen = me.sharing && !me.incognito && friends.length > 0;
    return {
      created: !existing,
      result: {
        booking: { id, memberId, sessionId, createdAt: existing?.created_at ?? now(), source: existing?.source ?? "app" },
        friendsGoing: going.map((f) => f.name),
        expected: quote(going.map((f) => ({ name: f.name, multiplier: Number(f.multiplier ?? 1) })), beyondDose),
        price: price === 0 ? say("free") : say("pricePaidAtClub", { price }),
        friendsWillSee: seen ? say("friendsWillSee", { friends: names(friends.map((f) => f.name)) }) : say("nobodySees"),
      },
    };
  });
}
