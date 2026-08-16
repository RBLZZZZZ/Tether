-- Swap the calendar integration from Outlook to Google Calendar (school
-- Microsoft account couldn't self-register an Entra app; personal Gmail
-- account works without any organizational approval).

drop table if exists outlook_connections;

create table google_connections (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  refresh_token text not null,
  token_expires_at timestamptz not null,
  connected_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table google_connections enable row level security;

create policy "google_connections_owner_all" on google_connections
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
