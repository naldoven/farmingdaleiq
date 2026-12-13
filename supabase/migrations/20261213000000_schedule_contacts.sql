-- Schedule emails (/people/schedule-emails): the store's own list of where to
-- email each team member their week when the scheduling provider is down.
--
-- Why a table: the schedule itself is pasted in from the schedule board each
-- week, and the board is shared by link, so it must not carry anyone's email
-- address. The addresses live here instead, behind people.manage, and the
-- screen matches a pasted schedule to them by name.
--
-- name is the person's name exactly as the scheduling provider lists it
-- ("Last, First M (Nickname)"), which is what the board uses as its key. It is
-- not a profile id on purpose: most team members have no account in this app.
-- The primary key makes saving the same list twice a no-op.
--
-- Deploy order: safe before the code. Nothing reads this until the page ships.

create table public.schedule_contacts (
  name text primary key check (char_length(name) between 1 and 120),
  email text not null check (char_length(email) between 3 and 254),
  updated_at timestamptz not null default now()
);

alter table public.schedule_contacts enable row level security;

-- One policy for read and write. Contact details for the whole team are
-- exactly what people.manage already guards on the roster.
create policy schedule_contacts_manage on public.schedule_contacts
  for all to authenticated
  using (public.has_permission('people.manage'))
  with check (public.has_permission('people.manage'));
