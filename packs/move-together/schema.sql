-- Move Together tables. Applied after db/schema.sql, inside DB_SCHEMA, at every server start. Every statement is safe
-- to run twice. One table per record of packages/shared/src/move-together.ts. Times are wall-clock text from now(),
-- days are "YYYY-MM-DD" text. Rows with source 'history' come from the wearable data or the made-up history (T2);
-- a demo reset deletes only rows with source 'app'.
--
-- Two areas (companion.md, section 3). Server data, social by nature: the tables without a prefix, no health word.
-- The private store: the tables named private_*. Only apps/web/src/server/move-together-private.ts reads or writes
-- them, and only the member's own routes (/api/members/[id]/...) and the demo reset import it. A test checks both.

-- Tables and columns the companion pivot removed. They never held real data.
drop table if exists flag;
drop table if exists checkup;
drop table if exists signal;
drop table if exists wearable_day;

-- A member is an app_user (so the phone's picker shows them) plus what the pack needs. Clinicians are app_user staff.
create table if not exists member (
  id text primary key references app_user(id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'clinician')),
  sharing boolean not null default true,
  code text not null unique check (code ~ '^\d{6}$'), -- the member's own code, for "Scan a friend" (spec 3)
  nudge_friends boolean not null default false,
  incognito boolean not null default false
);
alter table member add column if not exists nudge_friends boolean not null default false;
alter table member add column if not exists incognito boolean not null default false;
-- Each time her incognito switch changed (companion.md, section 3), so moments() knows that a card which came while it
-- was on was never shown to her, and can't count as ignored. Server data, like the switch; the demo reset clears it.
create table if not exists incognito_switch (
  member_id text not null references member(id) on delete cascade,
  at text not null,
  incognito boolean not null,
  source text not null default 'app' check (source in ('app', 'history'))
);
-- When a newcomer joined (the feed, companion.md section 7). Null: a member from before the demo.
alter table member add column if not exists joined_at text;
alter table member drop column if exists source, drop column if exists gender, drop column if exists age_band,
  drop column if exists device, drop column if exists cluster, drop column if exists usual_steps,
  drop column if exists resting_hr, drop column if exists effort_low, drop column if exists effort_high;

create table if not exists friendship (
  a text not null references member(id) on delete cascade,
  b text not null references member(id) on delete cascade,
  since text not null,
  primary key (a, b),
  check (a < b) -- one row per pair, in id order
);
-- A pair added in the app is 'app', so the demo reset removes it. Default 'history': rows from before this column are seeded.
alter table friendship add column if not exists source text not null default 'history' check (source in ('app', 'history'));

create table if not exists activity_type (
  id text primary key,
  label text not null,
  intensity text not null,
  back_pain_status text not null check (back_pain_status in ('suitable', 'with_adaptation', 'restricted', 'not_listed')),
  note text
);

create table if not exists club (
  id text primary key,
  name text not null,
  activity text not null references activity_type(id),
  area text not null,
  lat double precision,
  lng double precision,
  price_tier text,
  price_eur numeric not null,
  elite boolean not null default false,
  beginner_friendly boolean not null default true,
  notes text,
  checkin_code text unique check (checkin_code ~ '^\d{6}$') -- the 6 digits under the club's sticker (spec 4)
);

create table if not exists session_pattern (
  id text primary key,
  club_id text not null references club(id) on delete cascade,
  weekday text not null check (weekday in ('mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun')),
  start text not null,
  duration_min integer not null,
  spots_left integer not null
);
-- A session time or a beginner session the club added (the feed, companion.md section 7). Null: the usual timetable.
alter table session_pattern add column if not exists added_at text;
alter table session_pattern add column if not exists beginner boolean not null default false;

-- One dated session. id is "<pattern id>@<date>".
create table if not exists session_instance (
  id text primary key,
  pattern_id text references session_pattern(id) on delete cascade,
  club_id text references club(id) on delete cascade,
  activity text not null references activity_type(id),
  name text not null,
  area text not null,
  date text not null,
  start text not null,
  duration_min integer not null,
  price_eur numeric not null,
  spots_left integer not null,
  created_by text references member(id) -- always null: sessions created by members are cut
);
create index if not exists session_instance_date on session_instance (date);

create table if not exists plan (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  status text not null check (status in ('draft', 'approved', 'in_review')),
  limits jsonb not null default '[]',
  weekly_dose integer not null check (weekly_dose between 1 and 7),
  activity_types jsonb not null default '[]', -- [{ activityId, label, reason, source }]
  rest_days jsonb not null default '[]',
  approved_by text references app_user(id),
  approved_at text
);

create table if not exists booking (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  session_id text not null references session_instance(id) on delete cascade,
  created_at text not null,
  source text not null default 'app' check (source in ('app', 'history')),
  unique (member_id, session_id)
);

create table if not exists check_in (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  session_id text not null references session_instance(id) on delete cascade,
  at text not null,
  method text not null check (method in ('qr', 'code', 'friend', 'history')),
  source text not null default 'app' check (source in ('app', 'history')),
  shared boolean not null default true, -- sharing on and not incognito at check-in: only then does it count for a streak
  unique (member_id, session_id)
);
alter table check_in add column if not exists shared boolean not null default true;
-- 'friend': she scanned a friend's Profile QR during a session they both booked. Databases made before it get the wider check.
alter table check_in drop constraint if exists check_in_method_check;
alter table check_in add constraint check_in_method_check check (method in ('qr', 'code', 'friend', 'history'));

-- Derived from check_in by saveStreaks() (src/server/move-together-streaks.ts): seed the history as check-ins.
create table if not exists pair_streak (
  a text not null references member(id) on delete cascade,
  b text not null references member(id) on delete cascade,
  weeks integer not null default 0,
  multiplier numeric not null default 1.0 check (multiplier between 1 and 2),
  paused boolean not null default false,
  last_week_met text,
  primary key (a, b),
  check (a < b)
);

-- A friend sees "paused" and nothing else. No reason here: if she gives one, it is in private_pause_reason.
create table if not exists pause (
  member_id text not null references member(id) on delete cascade,
  week text not null, -- the Monday
  set_by text not null check (set_by in ('member', 'system', 'clinician')),
  source text not null default 'app' check (source in ('app', 'history')),
  primary key (member_id, week)
);
alter table pause drop column if exists reason;

-- Berries (companion.md, section 6). A spend is a negative amount.
create table if not exists ledger_entry (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  kind text not null default 'session'
    check (kind in ('session', 'together', 'plan_done', 'answer', 'new_club', 'welcome_back', 'newcomer', 'spend')),
  session_id text references session_instance(id) on delete cascade,
  base integer not null,
  multiplier numeric not null,
  amount integer not null,
  at text not null,
  source text not null default 'app' check (source in ('app', 'history'))
);
alter table ledger_entry add column if not exists kind text not null default 'session';
alter table ledger_entry alter column session_id drop not null;

-- The specs' `notification`: a card inside the app, no push.
create table if not exists invitation (
  id text primary key,
  for_member text not null references member(id) on delete cascade,
  about_member text not null references member(id) on delete cascade,
  session_id text not null references session_instance(id) on delete cascade,
  state text not null default 'shown' check (state in ('shown', 'joined', 'declined')),
  text text not null,
  at text not null, -- not shown before now() reaches it
  source text not null default 'app' check (source in ('app', 'history'))
);
-- For databases made before `at` and `source` (companion.md section 8, "How a step works")
alter table invitation add column if not exists member_requested boolean not null default false;
alter table invitation add column if not exists at text not null default '';
-- Booking invitations and joining notices remain current only while their sender holds the spot.
alter table invitation add column if not exists requires_booking boolean not null default false;
update invitation set requires_booking = true where not requires_booking and
  (member_requested or id = 'inv-' || about_member || '-' || for_member || '-' || session_id or
   text like '% is joining you at %');
alter table invitation add column if not exists source text not null default 'app' check (source in ('app', 'history'));

-- ── The private store ────────────────────────────────────────────────────────────────────────────────────────────

-- Her wearable profile (T1, T2), null for a member without wearable data.
create table if not exists private_profile (
  member_id text primary key references member(id) on delete cascade,
  source text not null default 'fixture' check (source in ('fixture', 'derived')),
  gender text,
  age_band text,
  device text,
  cluster text,
  usual_steps integer,
  resting_hr integer,
  effort_low integer,
  effort_high integer
);

-- Ephemeral context for a coaching follow-up. Never stores an utterance or reply.
create table if not exists private_chat_turn (
  id bigint generated always as identity primary key,
  member_id text not null references member(id) on delete cascade,
  at text not null,
  question text not null,
  reply text not null,
  local_readings boolean not null default false,
  offered_ids text[]
);
alter table private_chat_turn add column if not exists summary_key text;
alter table private_chat_turn add column if not exists conversation_summary text;
create index if not exists private_chat_by_member on private_chat_turn(member_id, at, id);

create table if not exists private_conversation_topic (
  member_id text primary key references member(id) on delete cascade,
  topic text not null check (topic in ('mental', 'social', 'physical', 'sessions')),
  at text not null,
  expires_at timestamptz not null,
  activity_id text references activity_type(id) on delete cascade
);

-- Present only while the member has explicitly opted into a recurring morning agenda.
create table if not exists private_morning_agenda (
  member_id text primary key references member(id) on delete cascade,
  send_at text not null check (send_at ~ '^(0[89]|1[01]):[0-5][0-9]$'),
  enabled_at text not null
);

-- Chosen by the member. A report is one explicit completion per calendar day.
create table if not exists private_wellbeing_goal (
  member_id text not null references member(id) on delete cascade,
  kind text not null check (kind in ('mental', 'social')),
  action text not null check (length(action) between 1 and 100),
  target integer not null check (target between 1 and 7),
  set_at text not null,
  primary key (member_id, kind)
);
create table if not exists private_goal_report (
  member_id text not null,
  kind text not null,
  day text not null,
  reported_at text not null,
  primary key (member_id, kind, day),
  foreign key (member_id, kind) references private_wellbeing_goal(member_id, kind) on delete cascade
);

-- Wearable days. Dates already shifted by 364 days; rows after the demo clock exist, so filter by now().
create table if not exists private_wearable_day (
  member_id text not null references member(id) on delete cascade,
  day text not null,
  steps integer,
  sleep_minutes integer,
  resting_hr integer,
  primary key (member_id, day)
);

create table if not exists private_signal (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  kind text not null check (kind = 'slow_week'),
  first_day text not null,
  last_day text not null,
  known_from text not null, -- not shown before now() reaches it
  value numeric not null,
  baseline numeric not null,
  status text not null default 'open' check (status in ('open', 'acted', 'dismissed')),
  response text
);

-- What the companion said first, for the budget: one unprompted message a day, none at night, none in incognito.
create table if not exists private_moment (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  kind text not null,
  at text not null,
  text text not null,
  session_id text references session_instance(id) on delete cascade,
  friend_id text references member(id) on delete cascade,
  answered_at text,
  source text not null default 'app' check (source in ('app', 'history'))
);

alter table private_moment add column if not exists action text; -- what a yes does, through act()
alter table private_moment add column if not exists replaces_session_id text;
-- What the card offers, so a stored moment is a whole Moment: its choices, whether it asks for a 1 to 10 feeling or for
-- her words, and the friend going to the session a yes gives up. Answered or not is read from private_answer up to
-- now(), never written back here, so stepping the clock back reopens a card and the reset keeps the scripted ones.
alter table private_moment add column if not exists replaces_friend_id text references member(id) on delete cascade;
alter table private_moment add column if not exists choices jsonb not null default '[]';
alter table private_moment add column if not exists feeling boolean not null default false;
alter table private_moment add column if not exists words boolean not null default false;
-- The model's wording of the card, with blanks ({friend}, {activity}, {start}…) that plain code fills on read from the
-- card's own values. Written once when the clock reaches the moment (wordDue); null keeps `text`. The reset clears it.
alter table private_moment add column if not exists wording text;
alter table private_moment add column if not exists status text not null default 'open'
  check (status in ('open', 'accepted', 'declined', 'later', 'ignored', 'expired'));

-- Why she paused a week, if she said (spec 4). One row per paused week; no row is "No reason". Apart from
-- private_answer so it never moves her level of care.
create table if not exists private_pause_reason (
  member_id text not null references member(id) on delete cascade,
  week text not null, -- the Monday, as in pause
  reason text not null check (reason in ('pain', 'unwell', 'away', 'busy', 'alone', 'club_closed', 'full', 'no_time', 'weather')),
  at text not null,
  source text not null default 'app' check (source in ('app', 'history')),
  primary key (member_id, week)
);

-- What she lets the companion do (companion.md, section 12). A row overrides the default level of an action.
create table if not exists private_mandate (
  member_id text not null references member(id) on delete cascade,
  action text not null,
  level text not null check (level in ('auto', 'ask', 'never')),
  standing_pattern_id text references session_pattern(id) on delete cascade,
  standing_friend_id text references member(id) on delete cascade,
  primary key (member_id, action)
);
alter table private_mandate add column if not exists source text not null default 'app' check (source in ('app', 'history'));

-- "What I did for you": every action act() took, asked or refused, with its undo window.
create table if not exists private_action (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  action text not null,
  params jsonb not null default '{}',
  origin text not null check (origin in ('proposal', 'said', 'standing')),
  outcome text not null check (outcome in ('done', 'asked', 'refused', 'undone')),
  reason text,
  text text not null,
  session_id text references session_instance(id) on delete cascade,
  at text not null,
  undo_until text,
  source text not null default 'app' check (source in ('app', 'history'))
);
-- The order lines were written in: act() writes several in the same second (booked, then told Marc), and the log
-- lists them newest first in that order, every time.
alter table private_action add column if not exists seq bigserial;

-- Her answers, kept as she gave them, with the model's reading of them.
create table if not exists private_answer (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  moment_id text not null,
  kind text not null,
  choice text not null,
  feeling integer check (feeling between 1 and 10),
  words text not null default '',
  read jsonb, -- ReadFeedbackOutput
  level text not null check (level in ('carry_on', 'ease_off', 'see_doctor')),
  at text not null,
  source text not null default 'app' check (source in ('app', 'history'))
);

-- Retire unplayed rehearsal cards on upgrade. Keep answered cards and their history.
update private_moment m set status = 'expired'
where m.source = 'history' and m.status = 'open' and m.member_id = 'sophie'
  and m.id in ('mo-sophie-2', 'mo-sophie-3', 'mo-sophie-4', 'mo-sophie-5', 'mo-sophie-6', 'mo-sophie-7')
  and not exists (select 1 from private_answer a where a.member_id = m.member_id and a.moment_id = m.id);

-- What the companion remembers: weights per activity, hour and friend, and her answers. She can edit and delete each line.
create table if not exists private_memory (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  kind text not null check (kind in ('activity', 'hour', 'friend', 'answer')),
  key text not null,
  text text not null,
  weight numeric not null default 0 check (weight between -1 and 1),
  at text not null,
  source text not null default 'app' check (source in ('app', 'history'))
);
-- One row per event (companion.md, section 13): a weight that moves, her edited text, or `forgets` when she deleted the
-- line. recall() adds them up to now(), so stepping the clock back hides newer memory. A check-in is read from check_in.
alter table private_memory add column if not exists forgets boolean not null default false;
create index if not exists private_memory_member on private_memory (member_id, at);

-- Her calendar (companion.md, section 13): made-up busy blocks, nothing read from a real calendar. Wall clock, no zone.
-- Only she sees a label; a friend's blocks are read as free or busy, never with their label.
create table if not exists private_busy (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  starts_at text not null,
  ends_at text not null check (ends_at > starts_at),
  label text not null,
  source text not null default 'history' check (source in ('app', 'history'))
);
create index if not exists private_busy_member on private_busy (member_id, starts_at);

-- ── Server data again ────────────────────────────────────────────────────────────────────────────────────────────

-- Totals over all users of the dataset (fair play, T4). A key and a JSON value.
create table if not exists fairplay_stat (
  key text primary key,
  value jsonb not null
);

-- Older local imports keyed snapshots by free-form aliases. Keep them intact for reconciliation.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = current_schema()
      and table_name = 'companion_wearable_context' and column_name = 'member_key') then
    alter table companion_wearable_context rename to companion_context_legacy;
  end if;
end $$;

-- Adopt tables created by earlier local imports, preserving their keys and data.
do $$
begin
  if to_regclass('wearable_source') is not null and to_regclass('private_wearable_source') is null then
    alter table wearable_source rename to private_wearable_source;
  end if;
  if to_regclass('companion_wearable_context') is not null and to_regclass('private_wearable_context') is null then
    alter table companion_wearable_context rename to private_wearable_context;
  end if;
end $$;

-- Wearable imports do not create accounts. Assign a source to an existing member once.
create table if not exists private_wearable_source (
  source_id text primary key,
  member_id text unique references member(id) on delete set null
);

-- Validate existing installations as well as fresh imports; preserve leading zeroes.
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'private_wearable_source'::regclass
      and conname = 'private_wearable_source_id_format') then
    alter table private_wearable_source add constraint private_wearable_source_id_format
      check (source_id collate "C" ~ '^U[0-9]{4}$');
  end if;
end $$;

create table if not exists private_wearable_context (
  source_id text not null references private_wearable_source(source_id) on delete cascade,
  demo_day date not null,
  data_through date not null check (data_through < demo_day),
  metrics jsonb not null,
  slow_week jsonb not null,
  device text not null,
  age_band text not null,
  constraint companion_source_snapshot_pk primary key (source_id, demo_day)
);
