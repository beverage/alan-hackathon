-- Move Together tables. Applied after db/schema.sql, inside DB_SCHEMA. Every statement is safe to run twice.
-- One table per record of packages/shared/src/move-together.ts. Times are wall-clock text from now(), days are
-- "YYYY-MM-DD" text. Rows with source 'history' come from the wearable data (thryve-plan.md, T2); a demo reset
-- deletes only rows with source 'app'.

-- A member is an app_user (so the phone's picker shows them) plus what the pack needs. Clinicians are app_user staff.
create table if not exists member (
  id text primary key references app_user(id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'clinician')),
  sharing boolean not null default true,
  code text not null unique check (code ~ '^\d{6}$'), -- the member's own code, for "Scan a friend" (spec 3)
  -- wearable fields (T2), null for a member without wearable data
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

create table if not exists friendship (
  a text not null references member(id) on delete cascade,
  b text not null references member(id) on delete cascade,
  since text not null,
  primary key (a, b),
  check (a < b) -- one row per pair, in id order
);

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
  method text not null check (method in ('qr', 'code', 'history')),
  source text not null default 'app' check (source in ('app', 'history')),
  unique (member_id, session_id)
);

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

-- Seen only by the member and their clinician. A friend sees "paused" and nothing else.
create table if not exists pause (
  member_id text not null references member(id) on delete cascade,
  week text not null, -- the Monday
  reason text,
  set_by text not null check (set_by in ('member', 'system', 'clinician')),
  source text not null default 'app' check (source in ('app', 'history')),
  primary key (member_id, week)
);

create table if not exists ledger_entry (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  session_id text not null references session_instance(id) on delete cascade,
  base integer not null,
  multiplier numeric not null,
  amount integer not null,
  at text not null,
  source text not null default 'app' check (source in ('app', 'history'))
);

create table if not exists checkup (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  week text not null,
  pain integer not null check (pain between 0 and 10),
  words text not null default '',
  signals jsonb not null, -- { painUp, wantsChange, worryingSymptom, nothingToDo }
  at text not null,
  source text not null default 'app' check (source in ('app', 'history'))
);

create table if not exists flag (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  kind text not null check (kind in ('pain', 'worrying_symptom', 'missed_dose')),
  words text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved')),
  at text not null
);

-- The specs' `notification`: a card inside the app, no push.
create table if not exists invitation (
  id text primary key,
  for_member text not null references member(id) on delete cascade,
  about_member text not null references member(id) on delete cascade,
  session_id text not null references session_instance(id) on delete cascade,
  state text not null default 'shown' check (state in ('shown', 'joined', 'declined')),
  text text not null
);

-- Wearable data (T1, T2). Dates already shifted by 364 days; rows after the demo clock exist, so filter by now().
create table if not exists wearable_day (
  member_id text not null references member(id) on delete cascade,
  day text not null,
  steps integer,
  sleep_minutes integer,
  resting_hr integer,
  primary key (member_id, day)
);

create table if not exists signal (
  id text primary key,
  member_id text not null references member(id) on delete cascade,
  kind text not null check (kind in ('slow_week', 'strain', 'drift', 'off_wrist')),
  first_day text not null,
  last_day text not null,
  known_from text not null, -- not shown before now() reaches it
  value numeric not null,
  baseline numeric not null,
  status text not null default 'open' check (status in ('open', 'acted', 'dismissed')),
  response text
);

-- Totals over all users of the dataset (fair play, T4). A key and a JSON value.
create table if not exists fairplay_stat (
  key text primary key,
  value jsonb not null
);
