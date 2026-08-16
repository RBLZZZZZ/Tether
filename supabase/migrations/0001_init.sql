-- Personal CRM initial schema.
-- Identity comes from Supabase's built-in auth.users; no shadow users table.

create extension if not exists pg_trgm;

create table contacts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  company text,
  role text,
  contact_info jsonb not null default '{}'::jsonb,
  bio text not null default '',
  first_meeting_date date,
  last_meeting_date date,
  last_meeting_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index contacts_owner_name_idx on contacts (owner_id, name);
create index contacts_name_trgm_idx on contacts using gin (name gin_trgm_ops);

create table interactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  raw_notes text not null,
  input_mode text not null check (input_mode in ('typed', 'voice')),
  interaction_summary text,
  bio_delta text,
  action_items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index interactions_contact_idx on interactions (contact_id, occurred_at desc);
create index interactions_owner_idx on interactions (owner_id);

create table reminders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid not null references contacts(id) on delete cascade,
  interaction_id uuid references interactions(id) on delete set null,
  due_date date not null,
  note text,
  status text not null default 'open' check (status in ('open', 'done', 'dismissed')),
  created_at timestamptz not null default now()
);

create index reminders_owner_status_idx on reminders (owner_id, status, due_date);
create index reminders_contact_idx on reminders (contact_id);

create table follow_up_emails (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  interaction_id uuid not null references interactions(id) on delete cascade,
  draft_text text not null,
  created_at timestamptz not null default now()
);

create index follow_up_emails_interaction_idx on follow_up_emails (interaction_id);

create table research_notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  interaction_id uuid not null references interactions(id) on delete cascade,
  topics jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index research_notes_interaction_idx on research_notes (interaction_id);

-- Keep contacts.first_meeting_date / last_meeting_date / last_meeting_notes in
-- sync with interactions, recomputed from scratch on every insert/update/delete
-- so backfilled or edited interactions never leave stale denormalized data.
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

  return coalesce(new, old);
end;
$$;

create trigger interactions_sync_contact
after insert or update or delete on interactions
for each row execute function sync_contact_meeting_fields();

-- Row Level Security: every table is owner-scoped.

alter table contacts enable row level security;
alter table interactions enable row level security;
alter table reminders enable row level security;
alter table follow_up_emails enable row level security;
alter table research_notes enable row level security;

create policy "contacts_owner_all" on contacts
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "interactions_owner_all" on interactions
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "reminders_owner_all" on reminders
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "follow_up_emails_owner_all" on follow_up_emails
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "research_notes_owner_all" on research_notes
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
