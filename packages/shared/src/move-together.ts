// Move Together: the pack's shared types. One Zod schema per record, per request body, per route response and per
// AI function output, from packs/move-together/companion.md (the companion, the private store, the Berries economy,
// the feed), specs.md ("Shared data and routes") and thryve-plan.md (the slow-week signal, fair play).
// Server, web pages and the phone app all import these.
// Rules that hold for every shape: friends never see a reason, shared text carries no health word, times are wall clock.
// Records marked "private store" are hers alone: only the routes under /api/members/[id] may read them.
import { z } from "zod";
import { Id } from "./schemas.ts";

/** Wall clock, "YYYY-MM-DDTHH:mm:ss", no time zone (from now()). */
export const WallTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/);
/** A calendar day, "YYYY-MM-DD". A week is named by its Monday. */
export const Day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const ClockTime = z.string().regex(/^\d{2}:\d{2}$/);
export const Weekday = z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);

// ── Records ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** sharing: friends see her bookings and check-ins. nudgeFriends: a friend may be asked to invite her.
 *  incognito: friends see nothing of hers, the companion sends nothing unprompted, sessions earn the base Berries. */
export const Member = z.object({
  id: Id,
  name: z.string(),
  role: z.enum(["member", "clinician"]),
  sharing: z.boolean(),
  nudgeFriends: z.boolean(),
  incognito: z.boolean(),
});
export type Member = z.infer<typeof Member>;

export const Friendship = z.object({ a: Id, b: Id, since: Day });
export type Friendship = z.infer<typeof Friendship>;

export const BackPainStatus = z.enum(["suitable", "with_adaptation", "restricted", "not_listed"]);
export const ActivityType = z.object({ id: Id, label: z.string(), intensity: z.string(), backPainStatus: BackPainStatus });
export type ActivityType = z.infer<typeof ActivityType>;

export const PlanActivity = z.object({ activityId: Id, label: z.string(), reason: z.string(), source: z.string() });
export const Plan = z.object({
  id: Id,
  memberId: Id,
  status: z.enum(["draft", "approved", "in_review"]),
  limits: z.array(z.string()),
  weeklyDose: z.number().int().min(1).max(7),
  activityTypes: z.array(PlanActivity).min(1).max(3),
  restDays: z.array(Weekday),
  approvedBy: Id.nullable(),
  approvedAt: WallTime.nullable(),
});
export type Plan = z.infer<typeof Plan>;

export const Club = z.object({ id: Id, name: z.string(), activity: Id, area: z.string(), priceEur: z.number() });
export type Club = z.infer<typeof Club>;

export const SessionPattern = z.object({
  id: Id,
  clubId: Id,
  weekday: Weekday,
  start: ClockTime,
  durationMin: z.number().int(),
  spotsLeft: z.number().int(),
});
export type SessionPattern = z.infer<typeof SessionPattern>;

/** One dated session. Generated from a pattern; a session created by a member has no pattern and no club. */
export const SessionInstance = z.object({
  id: Id,
  patternId: Id.nullable(),
  clubId: Id.nullable(),
  activity: Id,
  name: z.string(),
  area: z.string(),
  date: Day,
  start: ClockTime,
  durationMin: z.number().int(),
  priceEur: z.number(),
  spotsLeft: z.number().int(),
  createdBy: Id.nullable(),
});
export type SessionInstance = z.infer<typeof SessionInstance>;

/** `history` rows come from the wearable data (thryve-plan.md, T2); `app` rows from the demo itself. */
export const RowSource = z.enum(["app", "history"]);

export const Booking = z.object({ id: Id, memberId: Id, sessionId: Id, createdAt: WallTime, source: RowSource });
export type Booking = z.infer<typeof Booking>;

export const CheckIn = z.object({ id: Id, memberId: Id, sessionId: Id, at: WallTime, method: z.enum(["qr", "code", "friend", "history"]) });
export type CheckIn = z.infer<typeof CheckIn>;

export const PairStreak = z.object({
  a: Id,
  b: Id,
  weeks: z.number().int().min(0),
  multiplier: z.number().min(1).max(2),
  paused: z.boolean(),
  lastWeekMet: Day.nullable(),
});
export type PairStreak = z.infer<typeof PairStreak>;

/** A paused week costs nothing. It carries no reason: if she gives one, it is one of her answers (private store). */
export const Pause = z.object({ memberId: Id, week: Day, setBy: z.enum(["member", "system", "clinician"]) });
export type Pause = z.infer<typeof Pause>;

/** Berries (companion.md, section 6). Earned for showing up, never for volume or intensity; a spend is negative. */
export const LedgerKind = z.enum(["session", "together", "plan_done", "answer", "new_club", "welcome_back", "newcomer", "spend"]);
export const LedgerEntry = z.object({
  id: Id,
  memberId: Id,
  kind: LedgerKind,
  sessionId: Id.nullable(),
  base: z.number().int(),
  multiplier: z.number(),
  amount: z.number().int(),
  at: WallTime,
});
export type LedgerEntry = z.infer<typeof LedgerEntry>;

/** An invitation card inside the app (no push notifications). Its text carries no health word. */
export const Invitation = z.object({
  id: Id,
  forMember: Id,
  aboutMember: Id,
  sessionId: Id,
  state: z.enum(["shown", "joined", "declined"]),
  text: z.string(),
});
export type Invitation = z.infer<typeof Invitation>;

/** Private store. A change against the member's own baseline, from the wearable data. Never a diagnosis.
 *  Only the slow week remains (companion.md, section 2), and the member hears it first. */
export const Signal = z.object({
  id: Id,
  memberId: Id,
  kind: z.literal("slow_week"),
  firstDay: Day,
  lastDay: Day,
  knownFrom: WallTime,
  value: z.number(),
  baseline: z.number(),
  status: z.enum(["open", "acted", "dismissed"]),
  response: z.string().nullable(),
});
export type Signal = z.infer<typeof Signal>;

// ── The companion (challenge 1) ──────────────────────────────────────────────────────────────────────────────────

/** Plain code decides that there is a moment and which one (companion.md, section 4). */
export const MomentKind = z.enum([
  "slow_start",
  "friend_going",
  "tomorrow",
  "afterwards",
  "two_declines",
  "dose_reached",
  "week_at_risk",
  "welcome_back",
  "ease_off",
  "standing_offer",
]);
export type MomentKind = z.infer<typeof MomentKind>;

/** What the companion may do for her (companion.md, section 12). The same names in the mandate and the log. */
export const DelegateAction = z.enum([
  "propose",
  "book",
  "tell_friend",
  "invite_friend",
  "move_booking",
  "release_spot",
  "swap_gentler",
  "pause_week",
  "spend_berries",
  "share_with_clinician",
  "contact_doctor",
]);
export type DelegateAction = z.infer<typeof DelegateAction>;

/** auto: just do it and tell me. ask: ask me first. never. */
export const MandateLevel = z.enum(["auto", "ask", "never"]);
export type MandateLevel = z.infer<typeof MandateLevel>;

/** Why plain code refused an action, whatever the mandate says. */
export const RefusalReason = z.enum([
  "outside_plan",
  "beyond_dose",
  "see_doctor",
  "not_gentler",
  "busy",
  "incognito",
  "sharing_off",
  "mandate_never",
]);
export type RefusalReason = z.infer<typeof RefusalReason>;

/** The doctor boundary (companion.md, section 5). Plain code and fixed sentences, never the model. */
export const CareLevel = z.enum(["carry_on", "ease_off", "see_doctor"]);
export type CareLevel = z.infer<typeof CareLevel>;

/** Private store. What the companion says first. The model only words `text`; `feeling` asks for a 1 to 10 tap,
 *  `words` offers voice or typing. */
export const Moment = z.object({
  id: Id,
  memberId: Id,
  kind: MomentKind,
  at: WallTime,
  text: z.string(),
  session: z.object({ id: Id, name: z.string(), activity: z.string(), date: Day, start: ClockTime }).nullable(),
  friendName: z.string().nullable(),
  /** What a yes does, through act(). Null for a question that acts on nothing. */
  action: DelegateAction.nullable(),
  /** For swap_gentler and move_booking: the booking a yes gives up. */
  replaces: z
    .object({ id: Id, name: z.string(), activity: z.string(), date: Day, start: ClockTime, friendName: z.string().nullable() })
    .nullable(),
  choices: z.array(z.object({ id: z.string(), label: z.string() })).min(1).max(4),
  feeling: z.boolean(),
  words: z.boolean(),
});
export type Moment = z.infer<typeof Moment>;

/** Private store. One line of "What I did for you". Every action the companion takes, asks or refuses gets one. */
export const AgentAction = z.object({
  id: Id,
  memberId: Id,
  action: DelegateAction,
  origin: z.enum(["proposal", "said", "standing"]),
  outcome: z.enum(["done", "asked", "refused", "undone"]),
  reason: RefusalReason.nullable(),
  text: z.string(),
  sessionId: Id.nullable(),
  at: WallTime,
  /** Until when the undo works. Null when it cannot be undone (a message already sent, a refusal). */
  undoUntil: WallTime.nullable(),
});
export type AgentAction = z.infer<typeof AgentAction>;

/** Private store. One row of "What I may do for you". A standing booking is `book` at auto for one session pattern. */
export const MandateEntry = z.object({
  action: DelegateAction,
  level: MandateLevel,
  /** False for spend_berries, share_with_clinician and contact_doctor: they can never be raised to auto. */
  canRaise: z.boolean(),
  standing: z.object({ patternId: Id, friendId: Id.nullable(), label: z.string() }).nullable(),
});
export type MandateEntry = z.infer<typeof MandateEntry>;

/** Private store. Her answer, kept as she gave it. Her words are used, never her tone of voice. */
export const Answer = z.object({
  id: Id,
  memberId: Id,
  momentId: Id,
  kind: MomentKind,
  choice: z.string(),
  feeling: z.number().int().min(1).max(10).nullable(),
  words: z.string(),
  at: WallTime,
});
export type Answer = z.infer<typeof Answer>;

/** Private store. One line of what the companion remembers. She can edit and delete each line. */
export const MemoryLine = z.object({
  id: Id,
  memberId: Id,
  kind: z.enum(["activity", "hour", "friend", "answer"]),
  key: z.string(),
  text: z.string(),
  weight: z.number().min(-1).max(1),
  at: WallTime,
});
export type MemoryLine = z.infer<typeof MemoryLine>;

/** One line of the feed (companion.md, section 7). `audience` says who may see it; a route only returns what the
 *  reader may see. Nothing for friends, the pair or a club carries a reason or a health word. */
export const FeedItem = z.object({
  actorName: z.string().optional(),
  activityId: Id.optional(),
  clubName: z.string().optional(),
  /** The dated session a post is about, when there is one: the phone opens its details page. */
  sessionId: Id.optional(),
  id: Id,
  at: WallTime,
  kind: z.enum([
    "booked",
    "checked_in",
    "together",
    "streak_paused",
    "streak_resumed",
    "invitation",
    "guest_pass",
    "newcomer",
    "companion",
    "berries",
    "plan_done",
    "donation",
    "club_session",
  ]),
  audience: z.enum(["friends", "pair", "involved", "member", "nearby"]),
  text: z.string(),
});
export type FeedItem = z.infer<typeof FeedItem>;

// ── Request bodies ───────────────────────────────────────────────────────────────────────────────────────────────

export const CreateBooking = z.object({ memberId: Id, sessionId: Id });
export type CreateBooking = z.infer<typeof CreateBooking>;

/** A scan carries the session from the QR link; a typed code carries the 6 digits under the sticker. "friend" carries
 *  the 6 digits of a friend's own code, read off their Profile QR: both are checked in to the session they both booked
 *  that is open now (demo-script.md, to-do 4). */
export const CreateCheckIn = z.union([
  z.object({ memberId: Id, method: z.literal("qr"), sessionId: Id }),
  z.object({ memberId: Id, method: z.literal("code"), code: z.string().regex(/^\d{6}$/) }),
  z.object({ memberId: Id, method: z.literal("friend"), code: z.string().regex(/^\d{6}$/) }),
]);
export type CreateCheckIn = z.infer<typeof CreateCheckIn>;

export const CreatePause = z.object({ memberId: Id, week: Day });
export type CreatePause = z.infer<typeof CreatePause>;

/** Why she paused a week, if she says (spec 4, "Pause reasons": the ones a member sets). Null is "No reason", the
 *  default. Private store: no route a friend, a club or the club screen reaches returns it. */
export const PauseReason = z.enum(["pain", "unwell", "away", "busy", "alone", "club_closed", "full", "no_time", "weather"]);
export type PauseReason = z.infer<typeof PauseReason>;
/** `week` is any day of the paused week. */
export const SetPauseReason = z.object({ week: Day, reason: PauseReason.nullable() });
export type SetPauseReason = z.infer<typeof SetPauseReason>;
export const PauseReasonSet = z.object({ memberId: Id, week: Day, reason: PauseReason.nullable() });
export type PauseReasonSet = z.infer<typeof PauseReasonSet>;
/** Her own view of a week (the Monday): paused or not, and her reason. Only her own route returns it. */
export const WeekPause = z.object({ memberId: Id, week: Day, paused: z.boolean(), reason: PauseReason.nullable() });
export type WeekPause = z.infer<typeof WeekPause>;

/** By member id, or by the 6 digits she reads off her friend's profile (spec 3, check 7). */
export const CreateFriendship = z.union([
  z.object({ a: Id, b: Id }),
  z.object({ a: Id, code: z.string().regex(/^\d{6}$/) }),
]);
export type CreateFriendship = z.infer<typeof CreateFriendship>;

export const UpdateSharing = z.object({
  sharing: z.boolean().optional(),
  nudgeFriends: z.boolean().optional(),
  incognito: z.boolean().optional(),
});
export type UpdateSharing = z.infer<typeof UpdateSharing>;

export const UpdatePlan = z.object({
  weeklyDose: z.number().int().min(1).max(7).optional(),
  activityIds: z.array(Id).min(1).max(3).optional(),
  limits: z.array(z.string()).optional(),
});
export type UpdatePlan = z.infer<typeof UpdatePlan>;

export const ApprovePlan = z.object({ clinicianId: Id });
export type ApprovePlan = z.infer<typeof ApprovePlan>;

export const SetDemoClock = z.object({ now: WallTime.nullable() });
export type SetDemoClock = z.infer<typeof SetDemoClock>;

/** What she said or typed with a card open, and the card's choices: the server says which choice she meant. */
export const PickChoice = z.object({
  text: z.string().trim().min(1).max(500),
  choices: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) })).min(1).max(8),
});
export type PickChoice = z.infer<typeof PickChoice>;
/** The id of one of the choices sent, or null when her words answer none of them. */
export const PickedChoice = z.object({ choice: z.string().nullable() });
export type PickedChoice = z.infer<typeof PickedChoice>;

/** One tap, a 1 to 10 feeling, or a few words (typed or dictated). Any answer earns the same. */
export const AnswerMoment = z.object({
  momentId: Id,
  choice: z.string().min(1),
  feeling: z.number().int().min(1).max(10).optional(),
  words: z.string().trim().max(500).optional(),
});
export type AnswerMoment = z.infer<typeof AnswerMoment>;

export const UpdateMemoryLine = z.object({ text: z.string().trim().min(1).max(200) });
export type UpdateMemoryLine = z.infer<typeof UpdateMemoryLine>;

export const UpdateMandate = z.object({
  action: DelegateAction,
  level: MandateLevel,
  standing: z.object({ patternId: Id, friendId: Id.nullable() }).optional(),
});
export type UpdateMandate = z.infer<typeof UpdateMandate>;

/** Her voice (as text) or typing. readIntent reads it; act() decides. */
export const SayToCompanion = z.object({ text: z.string().trim().min(1).max(500) });
export type SayToCompanion = z.infer<typeof SayToCompanion>;

// ── Route responses ──────────────────────────────────────────────────────────────────────────────────────────────

/** What a friend sees of a pair: no reason, and no sign of which of the two paused. */
export const FriendStatus = z.object({ id: Id, name: z.string(), streakWeeks: z.number().int(), multiplier: z.number(), paused: z.boolean() });

const GoalSession = z.object({ date: Day, activity: z.string() });

export const MemberHome = z.object({
  member: Member,
  now: WallTime,
  plan: z.object({
    status: Plan.shape.status, weeklyDose: z.number().int(), doneThisWeek: z.number().int(), personalised: z.boolean(),
    completedSessions: z.array(GoalSession).optional(),
    nextBooking: GoalSession.extend({ start: ClockTime }).nullable().optional(),
  }).nullable(),
  berries: z.number().int(),
  invitations: z.array(Invitation.extend({ friendName: z.string(), activity: z.string(), start: ClockTime })),
  friends: z.array(FriendStatus),
});
export type MemberHome = z.infer<typeof MemberHome>;

export const SessionChoice = z.object({
  session: SessionInstance,
  friendsGoing: z.number().int(),
  friendNames: z.array(z.string()),
  privateReason: z.string(),
  sharedReason: z.string(),
});
export const SessionList = z.object({ date: Day, rankedBy: z.enum(["model", "fallback"]), items: z.array(SessionChoice) });
export type SessionList = z.infer<typeof SessionList>;

export const BerriesQuote = z.object({ base: z.number().int(), multiplier: z.number(), amount: z.number().int(), formula: z.string() });

export const BookingCreated = z.object({
  booking: Booking,
  friendsGoing: z.array(z.string()),
  expected: BerriesQuote,
  price: z.string(),
  friendsWillSee: z.string(),
});
export type BookingCreated = z.infer<typeof BookingCreated>;

/** One session as its member sees it, at any point of its life: before she books, once booked, after the check-in.
 *  `blocked` is the fixed sentence for why she can't book it (started, outside her plan, her care level), else null.
 *  `expected` is what a check-in would pay, `earned` what hers paid. `together` is the friends she checked in with. */
export const SessionDetail = BookingCreated.omit({ booking: true }).extend({
  now: WallTime,
  session: SessionInstance,
  activity: z.string(),
  privateReason: z.string().nullable(),
  blocked: z.string().nullable(),
  booked: z.boolean(),
  checkedInAt: WallTime.nullable(),
  together: z.array(z.string()),
  earned: z.number().int().nullable(),
});
export type SessionDetail = z.infer<typeof SessionDetail>;

export const CheckInResult = z.object({
  checkIn: CheckIn,
  together: z.array(z.string()),
  berries: BerriesQuote,
  pairs: z.array(z.object({ friendName: z.string(), multiplierNextWeek: z.number() })),
  planProgress: z.object({ done: z.number().int(), dose: z.number().int() }),
});
export type CheckInResult = z.infer<typeof CheckInResult>;

/** At most one moment at now(), none at night or in incognito. The phone shows a dot on the toy when there is one. */
export const CurrentMoment = z.object({ now: WallTime, level: CareLevel, moment: Moment.nullable() });
export type CurrentMoment = z.infer<typeof CurrentMoment>;

/** For see_doctor, `message` and `help` are fixed sentences, no session is proposed and nothing is booked.
 *  `berries` is the same whatever the answer says. */
export const AnswerResult = z.object({
  answer: Answer,
  level: CareLevel,
  message: z.string(),
  help: z.array(z.string()),
  booking: Booking.nullable(),
  berries: z.number().int(),
  /** What act() did, asked or refused because of this answer, in order. */
  actions: z.array(AgentAction),
});
export type AnswerResult = z.infer<typeof AnswerResult>;

/** For see_doctor, `message` and `help` are fixed sentences and nothing is booked. */
export const SayResult = z.object({ voiceTicket: z.string().optional(), level: CareLevel, message: z.string(), help: z.array(z.string()), actions: z.array(AgentAction) });
export type SayResult = z.infer<typeof SayResult>;

export const ActionLog = z.object({ memberId: Id, now: WallTime, items: z.array(AgentAction) });
export type ActionLog = z.infer<typeof ActionLog>;

export const Mandate = z.object({ memberId: Id, entries: z.array(MandateEntry) });
export type Mandate = z.infer<typeof Mandate>;

export const MemoryList = z.object({ memberId: Id, lines: z.array(MemoryLine) });
export type MemoryList = z.infer<typeof MemoryList>;

export const Feed = z.object({ memberId: Id, now: WallTime, items: z.array(FeedItem) });
export type Feed = z.infer<typeof Feed>;

export const Profile = z.object({
  member: Member,
  berries: z.number().int(),
  sessionsThisMonth: z.number().int(),
  bestStreak: z.number().int(),
  code: z.string().regex(/^\d{6}$/),
  friends: z.array(FriendStatus.extend({ sessionsTogether: z.number().int() })),
});
export type Profile = z.infer<typeof Profile>;

/** Nice to have (companion.md, section 2): only a summary the member chose to send. This route never reads the private
 *  store. One week of the strip; every field the watch doesn't measure is listed in `simulated`. */
export const ClinicianWeek = z.object({
  week: Day,
  sessions: z.number().int(),
  planned: z.number().int(),
  feeling: z.number().nullable(),
  sleepMinutes: z.number().int().nullable(),
  everydaySteps: z.number().int().nullable(),
  with: z.array(z.string()),
  paused: z.boolean(),
  simulated: z.array(z.string()),
});

export const ClinicianView = z.object({
  member: Member,
  plan: Plan,
  pauses: z.array(Pause),
  weeks: z.array(ClinicianWeek),
  standsOut: z.array(z.string()).max(5),
  wearDays: z.number().int(),
  shared: z.array(z.object({ friendName: z.string(), sessions: z.number().int() })),
});
export type ClinicianView = z.infer<typeof ClinicianView>;

/** The club screen. Names, the session, streaks and Berries, and nothing else: no plan, no pain, no reason. */
export const ProjectorCurrent = z.object({
  session: z.object({ id: Id, name: z.string(), area: z.string(), start: ClockTime, end: ClockTime }).nullable(),
  code: z.string().regex(/^\d{6}$/).nullable(),
  link: z.string().nullable(),
  checkedIn: z.array(z.object({ name: z.string(), at: WallTime })),
  together: z.object({ names: z.array(z.string()), streakWeeks: z.number().int(), berries: z.number().int() }).nullable(),
});
export type ProjectorCurrent = z.infer<typeof ProjectorCurrent>;

export const DemoClock = z.object({ now: WallTime });
export type DemoClock = z.infer<typeof DemoClock>;


const BackTest = z.object({ weeks: z.number().int(), lowRate: z.number(), flagRate: z.number(), caught: z.number(), right: z.number() });

/** Fair play (T4): totals over all users of the dataset, which may be shown. No per-user number. */
export const FairPlay = z.object({
  source: z.string(),
  users: z.number().int(),
  clusters: z.array(
    z.object({
      name: z.string(),
      users: z.number().int(),
      shareOfUsers: z.number(),
      shareOfTop100: z.number(),
      shareOfBottom100: z.number(),
      winsGroupOfTen: z.number(),
      winningWeekRate: z.number(),
    }),
  ),
  slowWeekMonTue: BackTest,
  slowWeekMonWed: BackTest,
});
export type FairPlay = z.infer<typeof FairPlay>;

/** Impact (companion.md, section 14): the pool's weeks without the app, and the assumptions the page draws its
 * simulated lines from. Totals and rates only, never a member id. */
export const Impact = z.object({
  baseline: z.object({
    source: z.string(),
    fromDataset: z.boolean(), // false: placeholder weeks, until impact-baseline.ts has run on the raw files
    users: z.number().int(),
    weeks: z.array(z.object({ week: Day, steps: z.number(), lowWeekShare: z.number().min(0).max(1) })).min(2),
  }),
  assumptions: z.object({
    stepsUpliftByLastWeek: z.number().min(0), // simulated
    lowWeeksCaught: z.number().min(0).max(1), // a dataset total: the fair-play back-test's `caught`
    caughtWeeksTurnedRound: z.number().min(0).max(1), // simulated
  }),
  simulated: z.object({
    members: z.number().int(),
    headline: z.array(z.object({ label: z.string(), value: z.number().min(0).max(1), note: z.string() })),
    funnel: z.array(z.object({ label: z.string(), count: z.number().int() })).min(2),
  }),
});
export type Impact = z.infer<typeof Impact>;

// ── AI function outputs (each a single model call through extract, rank or reply) ───────────────────────────────

export const DraftPlanOutput = z.object({
  limits: z.array(z.string()),
  weeklyDose: z.number().int().min(1).max(7),
  activityTypes: z.array(z.object({ activityId: Id, reason: z.string(), source: z.string() })).min(2).max(3),
});
export type DraftPlanOutput = z.infer<typeof DraftPlanOutput>;

export const RankSessionsOutput = z.object({
  items: z.array(z.object({ sessionId: Id, privateReason: z.string(), sharedReason: z.string() })),
});
export type RankSessionsOutput = z.infer<typeof RankSessionsOutput>;

export const NudgeOutput = z.object({ forMember: z.string(), forFriend: z.string() });
export type NudgeOutput = z.infer<typeof NudgeOutput>;

/** What the model reads in her answer. Plain code checks it and acts; it can only make the next list gentler. */
export const ReadFeedbackOutput = z.object({
  liked: z.boolean().nullable(),
  pain: z.enum(["up", "down", "same", "unknown"]),
  tired: z.boolean(),
  timeConflict: z.boolean(),
});
export type ReadFeedbackOutput = z.infer<typeof ReadFeedbackOutput>;

/** What she said, read by the model. A request then goes through act() like any other; the model never decides. */
export const ReadIntentOutput = z.object({
  kind: z.enum(["yes", "no", "later", "reason", "request", "none"]),
  reason: z.enum(["not_for_me", "bad_time", "not_feeling_well"]).nullable(),
  request: z
    .object({
      action: z.enum(["book", "move_booking", "release_spot", "pause_week", "stop"]),
      activity: z.string().nullable(),
      day: Weekday.nullable(),
    })
    .nullable(),
});
export type ReadIntentOutput = z.infer<typeof ReadIntentOutput>;
