-- Base tables, idea-free. Runs inside DB_SCHEMA (the runner creates it and sets search_path).
-- Every statement must be safe to run twice: the runner applies this file on every migrate.

create table if not exists app_user (
  id text primary key,
  name text not null,
  role text not null check (role in ('member', 'staff'))
);

-- The working slice
create table if not exists note (
  id text primary key default gen_random_uuid()::text,
  seq bigint generated always as identity unique, -- insertion order; wall-clock times can tie
  user_id text not null references app_user(id),
  text text not null,
  reply text,
  created_at text not null -- wall clock from now(), no time zone
);
