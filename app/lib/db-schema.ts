import { getTournamentMeta, POOL_SEASONS, TOURNAMENT_KEYS } from './tournament-config';

// Every scheduled event's lock time, as SQL values (season, tournament, lock), for the one-time
// backfill of league_season_events below.
const SCHEDULED_LOCKS_SQL = POOL_SEASONS.flatMap((season) =>
  TOURNAMENT_KEYS.flatMap((tid) => {
    const lock = getTournamentMeta(tid, season)?.lockAtUtc;
    return lock ? [`(${season}, '${tid}', '${lock}'::timestamptz)`] : [];
  }),
).join(',\n      ');

// User-data tables in Postgres (Supabase). Safe to run repeatedly: every statement is
// "if not exists". Applied by /api/admin/migrate-user-data before it copies data in.
//
// Row Level Security is on with no policies, so Supabase's public API keys can't read or
// write any of this; only the server, connecting with DATABASE_URL, can.
export const SCHEMA_SQL = `
create table if not exists users (
  id text primary key,
  email text not null unique,
  display_name text not null,
  password_hash text not null,
  password_salt text not null,
  active_league_id text,
  created_at timestamptz not null default now()
);

create table if not exists sessions (
  token_hash text primary key,
  user_id text not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists sessions_user_id_idx on sessions(user_id);

-- plan: 'founder' (free for life), 'unpaid', or a paid tier. member_limit null = unlimited.
create table if not exists leagues (
  id text primary key,
  name text not null,
  join_code text not null unique,
  plan text not null default 'unpaid',
  member_limit integer,
  created_by text references users(id) on delete set null,
  created_at timestamptz not null default now()
);

do $$ begin
  alter table users add constraint users_active_league_fk
    foreign key (active_league_id) references leagues(id) on delete set null;
exception when duplicate_object then null; end $$;

create table if not exists league_members (
  league_id text not null references leagues(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  role text not null default 'member' check (role in ('member', 'commissioner')),
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index if not exists league_members_user_id_idx on league_members(user_id);

create table if not exists league_tournaments (
  league_id text not null references leagues(id) on delete cascade,
  tournament_id text not null,
  picks_open boolean,
  lineup_locked boolean,
  payout_first double precision,
  payout_second double precision,
  payout_third double precision,
  winner_score double precision,
  primary key (league_id, tournament_id)
);

-- golfer_ids null = no roster saved (a row can exist for a tie-break alone).
create table if not exists rosters (
  league_id text not null,
  user_id text not null,
  tournament_id text not null,
  golfer_ids integer[],
  tie_break double precision,
  submitted_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (league_id, user_id, tournament_id),
  foreign key (league_id, user_id) references league_members(league_id, user_id) on delete cascade
);
create index if not exists rosters_tournament_idx on rosters(tournament_id);

-- Season the league is paid through (null for founder leagues, which never expire).
alter table leagues add column if not exists paid_season integer;

-- League season passes bought in the app (RevenueCat purchase id = id). Each one is spent once:
-- league_id / action are set when it's used to create, upgrade or renew a league.
create table if not exists league_purchases (
  id text primary key,
  user_id text not null references users(id) on delete cascade,
  product_id text not null,
  store text,
  is_sandbox boolean not null default false,
  purchased_at timestamptz,
  recorded_at timestamptz not null default now(),
  league_id text references leagues(id) on delete set null,
  action text,
  season integer,
  redeemed_at timestamptz
);
create index if not exists league_purchases_user_idx on league_purchases(user_id);

-- Venmo payments: each user's Venmo username (no @), each league's entry fee per tournament,
-- which commissioner collects entry fees, and the winners a commissioner has paid.
alter table users add column if not exists venmo text;
alter table leagues add column if not exists venmo_collector_id text references users(id) on delete set null;
-- Whether the league uses Venmo at all (asked when the league is created; the commissioner can change it).
alter table leagues add column if not exists venmo_enabled boolean not null default true;
-- The App Review demo league (filled by the admin's demo tool): shows finished results, never a
-- pre-tournament card.
alter table leagues add column if not exists is_demo boolean not null default false;
-- The demo league's stand-in salaries for sample events that had no salary list: { tournamentId: { golferId: salary } }.
alter table leagues add column if not exists demo_salaries jsonb;
alter table league_tournaments add column if not exists entry_fee double precision;
create table if not exists league_payouts_sent (
  league_id text not null references leagues(id) on delete cascade,
  tournament_id text not null,
  season integer not null,
  place integer not null,
  user_id text references users(id) on delete set null,
  amount double precision not null,
  sent_by text references users(id) on delete set null,
  sent_at timestamptz not null default now(),
  primary key (league_id, tournament_id, season, place)
);

-- One-time data changes, each applied once (the name is recorded so it never re-runs).
create table if not exists app_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);

-- The founder pool's $30 entry fee and Venmo (@claytont743) used to be built into the app; move
-- them into the data so they work like every other league's.
do $$
declare applied integer;
begin
  insert into app_migrations (name) values ('founder-pool-venmo-and-fees') on conflict do nothing;
  get diagnostics applied = row_count;
  if applied = 1 then
    update users set venmo = 'claytont743' where lower(email) = 'ctuck12@gmail.com' and venmo is null;
    update leagues set venmo_collector_id = (select id from users where lower(email) = 'ctuck12@gmail.com')
      where id = 'golf-majors-pool' and venmo_collector_id is null;
    insert into league_tournaments (league_id, tournament_id, entry_fee)
      select l.id, t.tid, 30 from leagues l
      cross join unnest(array['players', 'masters', 'pga', 'us-open', 'open']) as t(tid)
      where l.id = 'golf-majors-pool'
    on conflict (league_id, tournament_id) do update
      set entry_fee = coalesce(league_tournaments.entry_fee, excluded.entry_fee);
  end if;
end $$;

-- Seasons: picks are kept per season (rows from before this column are 2026's, the first
-- season), and a tournament's picks-open / lineup-lock / winner-score belong to one season's
-- event (state_season; null = 2026). Payouts and entry fees carry over from season to season.
alter table rosters add column if not exists season integer not null default 2026;
do $$
begin
  perform pg_advisory_xact_lock(2027001);
  if exists (
    select 1 from pg_constraint
    where conrelid = 'rosters'::regclass and contype = 'p' and pg_get_constraintdef(oid) not like '%season%'
  ) then
    alter table rosters drop constraint rosters_pkey;
    alter table rosters add constraint rosters_pkey primary key (league_id, user_id, tournament_id, season);
  end if;
end $$;
alter table rosters alter column season drop default;
alter table league_tournaments add column if not exists state_season integer;

-- One commissioner per league. Leagues that had several keep one (the creator, else the app
-- admin in the founder league, else whoever joined first); the others become members.
with ranked as (
  select m.league_id, m.user_id,
    row_number() over (
      partition by m.league_id
      order by (m.user_id = l.created_by) desc nulls last, (lower(u.email) = 'ctuck12@gmail.com') desc, m.joined_at asc, m.user_id asc
    ) as rn
  from league_members m
  join leagues l on l.id = m.league_id
  join users u on u.id = m.user_id
  where m.role = 'commissioner'
)
update league_members m set role = 'member'
from ranked r
where r.league_id = m.league_id and r.user_id = m.user_id and r.rn > 1;
create unique index if not exists league_members_one_commissioner on league_members(league_id) where role = 'commissioner';

-- Accounts confirm their email with a code (accounts from before this are counted as confirmed),
-- and can say they don't use Venmo so they aren't asked again.
alter table users add column if not exists email_verified_at timestamptz;
alter table users add column if not exists venmo_declined boolean not null default false;

-- Mobile numbers: each user's own (required at sign-up), and numbers a commissioner filled in for
-- members who haven't added one, so the commissioner can text the whole pool.
alter table users add column if not exists phone text;
-- They tapped "Skip" on the add-your-mobile prompt: the app stops asking (a number is optional).
alter table users add column if not exists phone_declined boolean not null default false;
alter table users add column if not exists tips jsonb;
-- The name of a league that was deleted while they were in it: shown once, the next time they
-- sign in ("<league> was deleted"), then cleared.
alter table users add column if not exists league_deleted_notice text;
-- The time zone the member's phone reports, for evening reminders at their own 7 / 8 PM.
alter table users add column if not exists time_zone text;
alter table league_members add column if not exists phone text;
-- One time: numbers commissioners filled in before those also went on the member's account.
-- Only fills accounts that have no number; a number the member saved themselves is kept.
do $$
declare applied integer;
begin
  insert into app_migrations (name) values ('league-phones-to-accounts') on conflict do nothing;
  get diagnostics applied = row_count;
  if applied = 1 then
    update users u set phone = m.phone
    from (select distinct on (user_id) user_id, phone from league_members where phone is not null order by user_id, joined_at desc nulls last) m
    where u.id = m.user_id and u.phone is null;
  end if;
end $$;
do $$
declare applied integer;
begin
  insert into app_migrations (name) values ('existing-accounts-email-verified') on conflict do nothing;
  get diagnostics applied = row_count;
  if applied = 1 then
    update users set email_verified_at = created_at where email_verified_at is null;
  end if;
end $$;

-- Payout plans: how a league splits the pot (see app/lib/payout-plan.ts), applied to every
-- tournament. Amounts a commissioner types in for one tournament override the plan for that
-- season's event only (payouts_season; older rows were for 2026).
alter table leagues add column if not exists payout_plan jsonb;
alter table league_tournaments add column if not exists payouts_season integer;
-- How members pay the entry fee when the commissioner doesn't use Venmo (e.g. "Cash or Zelle to
-- Clayton"). Shown at Submit and in the tournament-week text.
alter table leagues add column if not exists payment_note text;
-- Season championship: an optional season buy-in and how that pot is split (a payout plan).
alter table leagues add column if not exists season_fee double precision;
alter table leagues add column if not exists season_payout_plan jsonb;
do $$
declare applied integer;
begin
  insert into app_migrations (name) values ('founder-payout-plan') on conflict do nothing;
  get diagnostics applied = row_count;
  if applied = 1 then
    update leagues set payout_plan = '{"places":[{"mode":"percent","value":67.5},{"mode":"rest","value":0},{"mode":"fee","value":2}],"roundTo":5}'::jsonb
      where id = 'golf-majors-pool' and payout_plan is null;
  end if;
end $$;

-- Entry fee tracking: a member says they paid (Submit & Pay, or "I paid"), the commissioner
-- confirms it. One row per member per event; no row means not paid.
-- Season-long pools, decided each season: whether the league runs one that season, and if so its
-- buy-in and how that pot is split. No row for a season means the commissioner hasn't said yet.
-- (Season Standings always show; this only decides whether there's money on them.)
create table if not exists league_season_pools (
  league_id text not null references leagues(id) on delete cascade,
  season integer not null,
  enabled boolean not null,
  fee double precision,
  plan jsonb,
  updated_at timestamptz not null default now(),
  primary key (league_id, season)
);
do $$
declare applied integer;
begin
  insert into app_migrations (name) values ('season-pools-from-league-settings') on conflict do nothing;
  get diagnostics applied = row_count;
  if applied = 1 then
    insert into league_season_pools (league_id, season, enabled, fee, plan)
    select id, s.season, true, season_fee, season_payout_plan from leagues, (values (2026), (2027)) as s(season)
    where season_fee is not null and season_fee > 0
    on conflict do nothing;
  end if;
end $$;

create table if not exists league_entry_payments (
  league_id text not null references leagues(id) on delete cascade,
  tournament_id text not null,
  season integer not null,
  user_id text not null references users(id) on delete cascade,
  status text not null check (status in ('reported', 'confirmed')),
  updated_at timestamptz not null default now(),
  primary key (league_id, tournament_id, season, user_id)
);
-- How the member says they paid (Venmo, Zelle, Cash...), when they told us.
alter table league_entry_payments add column if not exists method text;
-- Reminder emails a commissioner sent, so they can't be sent again within a few hours.
create table if not exists league_reminders_sent (
  league_id text not null references leagues(id) on delete cascade,
  tournament_id text not null,
  season integer not null,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (league_id, tournament_id, season, kind)
);

-- iPhone push notification tokens (one row per device; a device moves to whoever signs in on it).
create table if not exists push_tokens (
  token text primary key,
  user_id text not null references users(id) on delete cascade,
  platform text not null default 'ios',
  updated_at timestamptz not null default now()
);
create index if not exists push_tokens_user on push_tokens (user_id);

-- Commissioner outreach ("Message Your Pool"), per league, tournament and season: app notifications
-- the commissioner sent (and which members opened the app afterward), and texts they opened from
-- the app (one row per member for one-by-one texts; user_id null for a group text).
create table if not exists league_push_sends (
  id text primary key,
  league_id text not null references leagues(id) on delete cascade,
  tournament_id text not null,
  season integer not null,
  sent_by text,
  sent_at timestamptz not null default now(),
  recipients text[] not null default '{}',
  unreachable text[] not null default '{}'
);
create index if not exists league_push_sends_lookup on league_push_sends (league_id, tournament_id, season, sent_at desc);
create table if not exists league_push_opens (
  send_id text not null references league_push_sends(id) on delete cascade,
  user_id text not null,
  opened_at timestamptz not null default now(),
  primary key (send_id, user_id)
);
create table if not exists league_texts (
  id bigserial primary key,
  league_id text not null references leagues(id) on delete cascade,
  tournament_id text not null,
  season integer not null,
  user_id text,
  texted_at timestamptz not null default now()
);
create index if not exists league_texts_lookup on league_texts (league_id, tournament_id, season);
-- Which message was texted: 'open' (picks are open) or 'last-call' (lock is coming).
alter table league_texts add column if not exists kind text not null default 'open';

-- Pool announcements: a commissioner's short update to everyone in the league (app notification,
-- and a pop-up the next time each member opens the app), and who has seen each one.
create table if not exists league_announcements (
  id text primary key,
  league_id text not null references leagues(id) on delete cascade,
  sent_by text,
  sender_name text,
  title text not null,
  body text not null,
  sent_at timestamptz not null default now(),
  recipients text[] not null default '{}'
);
create index if not exists league_announcements_lookup on league_announcements (league_id, sent_at desc);
create table if not exists league_announcement_seen (
  announcement_id text not null references league_announcements(id) on delete cascade,
  user_id text not null,
  seen_at timestamptz not null default now(),
  primary key (announcement_id, user_id)
);

-- Each league's final standings per tournament and season ("Past Results"). Saved when a member
-- views a finished tournament; the larger snapshot wins.
create table if not exists league_standings_archive (
  league_id text not null references leagues(id) on delete cascade,
  tournament_id text not null,
  season integer not null,
  standings jsonb not null,
  payouts jsonb,
  saved_at timestamptz not null default now(),
  primary key (league_id, tournament_id, season)
);

-- Copies of important data that lives in Redis (salary lists, lock times, etc.), taken nightly.
create table if not exists redis_backups (
  key text primary key,
  value text not null,
  backed_up_at timestamptz not null default now()
);

-- Support reference codes: one per account ("GMP-7KQ2X9"), put at the bottom of every "Contact us"
-- email so the support agent can look up who wrote in. Each tap on Contact us records what they were
-- on (app version, device, screen, league) under the code; only the latest few are kept.
create table if not exists support_refs (
  code text primary key,
  user_id text not null unique references users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists support_contacts (
  id bigserial primary key,
  code text not null references support_refs(code) on delete cascade,
  league_id text,
  details jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists support_contacts_code_idx on support_contacts (code, created_at desc);

-- What the support agent (or the admin) did through /api/admin/support/actions/...: one row per
-- call, who asked, which account, the Gmail thread it was for, and the outcome. Also how those
-- actions are rate-limited and kept from repeating. Goes with the account when it is deleted.
create table if not exists support_actions (
  id bigserial primary key,
  action text not null,
  user_id text references users(id) on delete cascade,
  actor text not null,
  thread text,
  outcome text not null,
  detail text,
  created_at timestamptz not null default now()
);
create index if not exists support_actions_user_idx on support_actions (user_id, action, created_at desc);
create index if not exists support_actions_created_idx on support_actions (created_at desc);

-- Confirm links for the support actions that would change something (delete an account, change the
-- sign-in email, hand over a league, apply a season pass): the action only emails a single-use link
-- to the account's own sign-in email, and the change happens when the owner opens it and presses
-- Confirm (/support/confirm). Only a SHA-256 of the link's token is stored. A newer request of the
-- same kind replaces the older link (used_at set, result 'replaced'). payload holds what will happen
-- (and, for an email change, the hash of the code sent to the new address).
create table if not exists support_confirmations (
  id bigserial primary key,
  token_hash text not null unique,
  user_id text not null references users(id) on delete cascade,
  action text not null,
  payload jsonb not null default '{}'::jsonb,
  thread text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  result text
);
create index if not exists support_confirmations_user_idx on support_confirmations (user_id, action, created_at desc);

-- Which tournaments each league plays, per season (see app/lib/season-events.ts). No row = played.
-- 'before_start': the league was created after that event's picks locked (fixed).
-- 'skipped': the commissioner isn't playing it this season (changeable until its picks lock).
create table if not exists league_season_events (
  league_id text not null references leagues(id) on delete cascade,
  season integer not null,
  tournament_id text not null,
  status text not null check (status in ('skipped', 'before_start')),
  set_by text references users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (league_id, season, tournament_id)
);
-- One time: events that had teed off before each league was created (its first season's earlier
-- events, and any earlier season). Only events the
-- league has no picks, results or entry fees for, so nothing a league already played is set aside.
-- The founder league and the demo league play everything.
do $$
declare applied integer;
begin
  insert into app_migrations (name) values ('league-season-events-backfill') on conflict do nothing;
  get diagnostics applied = row_count;
  if applied = 1 then
    insert into league_season_events (league_id, season, tournament_id, status)
    select l.id, s.season, s.tid, 'before_start'
    from leagues l
    join (values
      ${SCHEDULED_LOCKS_SQL}
    ) as s(season, tid, lock_at) on s.lock_at <= l.created_at
    where l.id <> 'golf-majors-pool' and coalesce(l.is_demo, false) = false
      and not exists (select 1 from rosters r where r.league_id = l.id and r.tournament_id = s.tid and r.season = s.season
        and r.golfer_ids is not null and cardinality(r.golfer_ids) > 0)
      and not exists (select 1 from league_standings_archive a where a.league_id = l.id and a.tournament_id = s.tid and a.season = s.season)
      and not exists (select 1 from league_entry_payments p where p.league_id = l.id and p.tournament_id = s.tid and p.season = s.season)
    on conflict do nothing;
  end if;
end $$;

alter table users enable row level security;
alter table sessions enable row level security;
alter table leagues enable row level security;
alter table league_members enable row level security;
alter table league_tournaments enable row level security;
alter table rosters enable row level security;
alter table league_purchases enable row level security;
alter table league_payouts_sent enable row level security;
alter table app_migrations enable row level security;
alter table league_standings_archive enable row level security;
alter table redis_backups enable row level security;
alter table league_entry_payments enable row level security;
alter table league_season_pools enable row level security;
alter table league_reminders_sent enable row level security;
alter table push_tokens enable row level security;
alter table league_push_sends enable row level security;
alter table league_push_opens enable row level security;
alter table league_texts enable row level security;
alter table league_announcements enable row level security;
alter table league_announcement_seen enable row level security;
alter table support_refs enable row level security;
alter table support_contacts enable row level security;
alter table support_actions enable row level security;
alter table support_confirmations enable row level security;
alter table league_season_events enable row level security;
`;
