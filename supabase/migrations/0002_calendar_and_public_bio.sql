-- v2: Outlook calendar connection, public bio (separate from the existing
-- AI-maintained "personal" bio), and a denormalized follow-up flag.

-- The original AI-maintained bio is built from private conversation notes;
-- rename it to make room for a second, publicly-sourced bio.
alter table contacts rename column bio to personal_bio;

alter table contacts add column public_bio text;
alter table contacts add column public_bio_sources jsonb not null default '[]'::jsonb;
alter table contacts add column public_bio_source_url text;
alter table contacts add column public_bio_generated_at timestamptz;

-- Denormalized so the home-page list query stays a single index scan as the
-- contact list grows, rather than a per-row subquery against reminders/interactions.
alter table contacts add column needs_follow_up boolean not null default false;

create or replace function recompute_needs_follow_up(target_contact_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update contacts c
  set needs_follow_up = (
    exists (
      select 1 from reminders r
      where r.contact_id = target_contact_id and r.status = 'open'
    )
    or exists (
      select 1
      from jsonb_array_elements(
        coalesce(
          (
            select i.action_items from interactions i
            where i.contact_id = target_contact_id
            order by i.occurred_at desc, i.created_at desc
            limit 1
          ),
          '[]'::jsonb
        )
      ) as item
      where coalesce((item->>'done')::boolean, false) = false
    )
  )
  where c.id = target_contact_id;
end;
$$;

-- Extend the existing interactions trigger function (rather than adding a
-- second trigger on the same table/events) so it also keeps needs_follow_up
-- in sync whenever action items change.
create or replace function sync_contact_meeting_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_contact_id uuid;
begin
  target_contact_id := coalesce(new.contact_id, old.contact_id);

  update contacts c
  set
    first_meeting_date = agg.first_date,
    last_meeting_date = agg.last_date,
    last_meeting_notes = agg.last_summary,
    updated_at = now()
  from (
    select
      min(i.occurred_at)::date as first_date,
      max(i.occurred_at)::date as last_date,
      (
        select i2.interaction_summary
        from interactions i2
        where i2.contact_id = target_contact_id
        order by i2.occurred_at desc, i2.created_at desc
        limit 1
      ) as last_summary
    from interactions i
    where i.contact_id = target_contact_id
  ) agg
  where c.id = target_contact_id;

  perform recompute_needs_follow_up(target_contact_id);

  return coalesce(new, old);
end;
$$;

-- reminders had no trigger before now — a reminder's status also affects
-- needs_follow_up independently of any interaction change.
create or replace function trigger_recompute_follow_up_from_reminders()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform recompute_needs_follow_up(coalesce(new.contact_id, old.contact_id));
  return coalesce(new, old);
end;
$$;

create trigger reminders_sync_follow_up
after insert or update or delete on reminders
for each row execute function trigger_recompute_follow_up_from_reminders();

-- Backfill the flag for any contacts that already exist.
do $$
declare
  c record;
begin
  for c in select id from contacts loop
    perform recompute_needs_follow_up(c.id);
  end loop;
end;
$$;

-- Outlook calendar connection (one per user).
create table outlook_connections (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  refresh_token text not null,
  token_expires_at timestamptz not null,
  connected_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table outlook_connections enable row level security;

create policy "outlook_connections_owner_all" on outlook_connections
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
