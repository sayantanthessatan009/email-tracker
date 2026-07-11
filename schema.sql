-- Run this in Supabase SQL editor

create table if not exists email_tracking (
  id uuid primary key default gen_random_uuid(),
  tracking_id text unique not null,      -- random id embedded in pixel URL
  recipient text not null,               -- supplier email address
  subject text,
  sent_at timestamptz default now(),
  first_opened_at timestamptz,
  last_opened_at timestamptz,
  open_count int default 0
);

create table if not exists email_open_events (
  id uuid primary key default gen_random_uuid(),
  tracking_id text references email_tracking(tracking_id),
  opened_at timestamptz default now(),
  ip text,
  user_agent text
);

-- Row Level Security (optional, lock down if this table is public-facing)
alter table email_tracking enable row level security;
alter table email_open_events enable row level security;

create policy "service role full access" on email_tracking
  for all using (true) with check (true);
create policy "service role full access" on email_open_events
  for all using (true) with check (true);
