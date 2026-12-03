-- Cleaning: front of house and back of house run as two separate boards
-- (docs/CLEANING-PLAN.md "Front and back of house", Naldo 2026-12-02).
--
-- Until now both sides shared one cap grid, one coordinator list and one
-- trend. The module was built for back of house, and once front of house
-- items were approved (85 by December) FOH rotating cleans started taking
-- BOH slots. A zone already knows its side; this migration makes caps,
-- planning rights and the trend follow it.
--
-- Not here: who owns a missed clean on each side. That still reads the
-- Setup's shift leader for both sides and waits on a decision, because the
-- store has not posted a Setup yet (see the plan, "Open: miss owner").
--
-- Run this right before the code that reads it deploys: the old settings
-- screen saves caps on (weekday, half) and tags coordinators without a side,
-- and the old "Build now" claims the week with the planner's own login. All
-- three fail (with a visible error, nothing is lost) between this migration
-- and the deploy. Everything else the old code does keeps working, including
-- the hourly build, which runs with the service role.
-- Every step is guarded, so a re-run changes nothing.

-- Side of an area or item ---------------------------------------------------------
-- Security definer so a policy can ask for a row's side whatever the caller's
-- own read rights are. They return only 'foh' or 'boh', nothing to leak.

create or replace function public.cleaning_zone_side(p_zone_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select z.side from public.cleaning_zones z where z.id = p_zone_id;
$$;

create or replace function public.cleaning_item_side(p_item_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select z.side
  from public.cleaning_items i
  join public.cleaning_zones z on z.id = i.zone_id
  where i.id = p_item_id;
$$;

revoke all on function public.cleaning_zone_side(uuid) from public, anon, authenticated;
revoke all on function public.cleaning_item_side(uuid) from public, anon, authenticated;
grant execute on function public.cleaning_zone_side(uuid) to authenticated, service_role;
grant execute on function public.cleaning_item_side(uuid) to authenticated, service_role;

-- Coordinators per side -----------------------------------------------------------
-- One row per person per side, so tagging and untagging one side is a single
-- insert or delete and can never disturb the other. Everyone tagged before
-- the split planned both sides, so each keeps both.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'cleaning_coordinators' and column_name = 'side'
  ) then
    alter table public.cleaning_coordinators
      add column side text not null default 'boh' check (side in ('foh', 'boh'));
    alter table public.cleaning_coordinators drop constraint cleaning_coordinators_pkey;
    alter table public.cleaning_coordinators add primary key (user_id, side);
    insert into public.cleaning_coordinators (user_id, side, added_by, added_at)
    select user_id, 'foh', added_by, added_at
    from public.cleaning_coordinators
    where side = 'boh'
    on conflict (user_id, side) do nothing;
    -- No default: a tag must say which side it is for.
    alter table public.cleaning_coordinators alter column side drop default;
  end if;
end;
$$;

-- can_plan_cleaning() keeps its meaning, "plans at least one side": it still
-- decides who may read the module and build a week. This is the check for
-- changing one side's plan. Role-level planners (Location Manager, Director)
-- plan both. A null or unknown side is refused.
create or replace function public.can_plan_cleaning_side(p_side text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(p_side in ('foh', 'boh'), false)
    and (
      public.has_permission('cleaning.plan')
      or exists (
        select 1
        from public.cleaning_coordinators c
        join public.profiles p on p.id = c.user_id
        where c.user_id = auth.uid()
          and c.side = p_side
          and p.active = true
      )
    );
$$;

revoke all on function public.can_plan_cleaning_side(text) from public, anon, authenticated;
grant execute on function public.can_plan_cleaning_side(text) to authenticated;

-- Planner writes follow the side ---------------------------------------------------
-- Reads stay as they were (any leader or planner sees both sides). Every
-- planner write now checks the side of the row it touches, so a front of
-- house coordinator cannot move, skip, approve, retire or re-cap anything in
-- the back, even with a direct API call. `using` checks the row as it is and
-- `with check` the row as it would be, so a zone or item cannot be handed
-- across to the other side either.

drop policy if exists cleaning_zones_write on public.cleaning_zones;
create policy cleaning_zones_write on public.cleaning_zones
  for all to authenticated
  using (public.can_plan_cleaning_side(side))
  with check (public.can_plan_cleaning_side(side));

drop policy if exists cleaning_items_insert on public.cleaning_items;
create policy cleaning_items_insert on public.cleaning_items
  for insert to authenticated
  with check (
    public.can_plan_cleaning_side(public.cleaning_zone_side(zone_id))
    or (
      public.has_permission('cleaning.complete')
      and status = 'draft'
      and created_by = auth.uid()
      and approved_by is null
      and approved_at is null
    )
  );

drop policy if exists cleaning_items_update on public.cleaning_items;
create policy cleaning_items_update on public.cleaning_items
  for update to authenticated
  using (public.can_plan_cleaning_side(public.cleaning_zone_side(zone_id)))
  with check (public.can_plan_cleaning_side(public.cleaning_zone_side(zone_id)));

drop policy if exists cleaning_items_delete on public.cleaning_items;
create policy cleaning_items_delete on public.cleaning_items
  for delete to authenticated
  using (public.can_plan_cleaning_side(public.cleaning_zone_side(zone_id)));

drop policy if exists cleaning_item_photos_update on public.cleaning_item_photos;
create policy cleaning_item_photos_update on public.cleaning_item_photos
  for update to authenticated
  using (public.can_plan_cleaning_side(public.cleaning_item_side(item_id)))
  with check (public.can_plan_cleaning_side(public.cleaning_item_side(item_id)));

drop policy if exists cleaning_item_photos_delete on public.cleaning_item_photos;
create policy cleaning_item_photos_delete on public.cleaning_item_photos
  for delete to authenticated
  using (public.can_plan_cleaning_side(public.cleaning_item_side(item_id)));

-- Three policies instead of one "for all": a "for all" policy also counts as
-- a read policy, and this one looks up the side of every row. Reads of the
-- whole table (last-cleaned dates, a month of stats, Home) would pay that
-- lookup per row for nothing, since cleaning_assignments_select already
-- decides who reads.
drop policy if exists cleaning_assignments_write on public.cleaning_assignments;
drop policy if exists cleaning_assignments_insert on public.cleaning_assignments;
create policy cleaning_assignments_insert on public.cleaning_assignments
  for insert to authenticated
  with check (public.can_plan_cleaning_side(public.cleaning_item_side(item_id)));

drop policy if exists cleaning_assignments_update on public.cleaning_assignments;
create policy cleaning_assignments_update on public.cleaning_assignments
  for update to authenticated
  using (public.can_plan_cleaning_side(public.cleaning_item_side(item_id)))
  with check (public.can_plan_cleaning_side(public.cleaning_item_side(item_id)));

drop policy if exists cleaning_assignments_delete on public.cleaning_assignments;
create policy cleaning_assignments_delete on public.cleaning_assignments
  for delete to authenticated
  using (public.can_plan_cleaning_side(public.cleaning_item_side(item_id)));

drop policy if exists cleaning_atd_finds_update on public.cleaning_atd_finds;
create policy cleaning_atd_finds_update on public.cleaning_atd_finds
  for update to authenticated
  using (public.can_plan_cleaning_side(public.cleaning_zone_side(zone_id)))
  with check (public.can_plan_cleaning_side(public.cleaning_zone_side(zone_id)));

drop policy if exists cleaning_atd_finds_delete on public.cleaning_atd_finds;
create policy cleaning_atd_finds_delete on public.cleaning_atd_finds
  for delete to authenticated
  using (public.can_plan_cleaning_side(public.cleaning_zone_side(zone_id)));

-- The week row is shared by both sides ------------------------------------------
-- One row, one build claim and one "built" stamp cover the whole store, so a
-- planner of one side must not be able to write them: stamping built_at or a
-- far-future build_started_at on a week would stop the other side's build for
-- good. The build now runs with the service role (the hourly job, and "Build
-- now" after its own permission check), so signed-in users no longer update
-- this table at all, and may only open a week as a bare row (pulling a clean
-- into a week the build has not made yet).

drop policy if exists cleaning_weeks_update on public.cleaning_weeks;

drop policy if exists cleaning_weeks_insert on public.cleaning_weeks;
create policy cleaning_weeks_insert on public.cleaning_weeks
  for insert to authenticated
  with check (
    public.can_plan_cleaning()
    and build_started_at is null
    and built_at is null
    and published_at is null
  );

-- Slot caps per side ---------------------------------------------------------------
-- Each side gets its own grid, so a front of house rotating clean never takes
-- a back of house slot. Front of house starts as a copy of the grid in force.

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'cleaning_slot_caps' and column_name = 'side'
  ) then
    alter table public.cleaning_slot_caps
      add column side text not null default 'boh' check (side in ('foh', 'boh'));
    alter table public.cleaning_slot_caps drop constraint cleaning_slot_caps_pkey;
    alter table public.cleaning_slot_caps add primary key (side, weekday, half);
    insert into public.cleaning_slot_caps (side, weekday, half, max_variables)
    select 'foh', weekday, half, max_variables
    from public.cleaning_slot_caps
    where side = 'boh'
    on conflict (side, weekday, half) do nothing;
    alter table public.cleaning_slot_caps alter column side drop default;
  end if;
end;
$$;

drop policy if exists cleaning_slot_caps_write on public.cleaning_slot_caps;
create policy cleaning_slot_caps_write on public.cleaning_slot_caps
  for all to authenticated
  using (public.can_plan_cleaning_side(side))
  with check (public.can_plan_cleaning_side(side));

-- Reject, per side -----------------------------------------------------------------
-- Same function as 20261026030000_cleaning_board.sql with one added check:
-- the caller must plan the side the clean belongs to.

create or replace function public.reject_cleaning_assignment(
  p_assignment_id uuid,
  p_note text,
  p_redo_date date,
  p_redo_half text
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.cleaning_assignments%rowtype;
  v_item uuid;
  v_date date := p_redo_date;
  v_half text := p_redo_half;
  v_new uuid;
begin
  if not public.can_plan_cleaning() then
    raise exception 'cleaning.plan required' using errcode = '42501';
  end if;
  select item_id into v_item from public.cleaning_assignments where id = p_assignment_id;
  if v_item is not null and not public.can_plan_cleaning_side(public.cleaning_item_side(v_item)) then
    raise exception 'cleaning.plan required for this side' using errcode = '42501';
  end if;
  if p_note is null or char_length(btrim(p_note)) = 0 or char_length(p_note) > 300 then
    raise exception 'note required' using errcode = '22023';
  end if;
  if v_half not in ('am', 'pm') or v_date is null then
    raise exception 'bad redo slot' using errcode = '22023';
  end if;
  if extract(isodow from v_date) = 7 then
    v_date := v_date + 1;
    v_half := 'am';
  end if;

  update public.cleaning_assignments
     set rejected_by = auth.uid(), rejected_at = now(), reject_note = btrim(p_note)
   where id = p_assignment_id
     and status in ('done', 'not_needed')
     and rejected_at is null
  returning * into v_row;
  if not found then
    -- A retry after a lost response finds its own work done; say so rather
    -- than report a failure.
    if exists (
      select 1 from public.cleaning_assignments
      where id = p_assignment_id and rejected_at is not null
    ) then
      return 'already_rejected';
    end if;
    return 'not_open';
  end if;

  -- The item may already hold the chosen slot (a constant that runs daily);
  -- walk forward one half at a time until a free one turns up.
  for i in 1..12 loop
    insert into public.cleaning_weeks (week_start)
    values (public.cleaning_week_start(v_date))
    on conflict (week_start) do nothing;

    insert into public.cleaning_assignments (week_start, item_id, date, half, origin, carried_from_id)
    values (public.cleaning_week_start(v_date), v_row.item_id, v_date, v_half, 'redo', v_row.id)
    on conflict (item_id, date, half) do nothing
    returning id into v_new;
    exit when v_new is not null;

    if v_half = 'am' then
      v_half := 'pm';
    else
      v_half := 'am';
      v_date := public.cleaning_next_open_day(v_date);
    end if;
  end loop;

  return 'rejected';
end;
$$;

revoke all on function public.reject_cleaning_assignment(uuid, text, date, text) from public, anon, authenticated;
grant execute on function public.reject_cleaning_assignment(uuid, text, date, text) to authenticated;

-- Store trend per side -------------------------------------------------------------
-- Same counts as 20261026070000_cleaning_finds_and_trend.sql, optionally for
-- one side. The old one-argument function is dropped rather than kept beside
-- this one: two overloads that both accept a lone p_weeks would make every
-- existing call ambiguous. A call without p_side still means the whole store.

drop function if exists public.cleaning_store_trend(int);

create or replace function public.cleaning_store_trend(p_weeks int default 12, p_side text default null)
returns table (week_start date, owed int, on_time int, missed int)
language sql
stable
security definer
set search_path = public
as $$
  with tz as (
    select coalesce((select timezone from public.stores limit 1), 'America/New_York') as name
  ),
  bounds as (
    select (now() at time zone (select name from tz))::date as today
  )
  select
    a.week_start,
    count(*) filter (where a.status in ('done', 'not_needed', 'missed'))::int as owed,
    count(*) filter (
      where a.status in ('done', 'not_needed')
        and a.rejected_at is null
        and (a.completed_at at time zone (select name from tz))::date <= a.date
    )::int as on_time,
    count(*) filter (where a.status = 'missed')::int as missed
  from public.cleaning_assignments a
  join public.cleaning_items i on i.id = a.item_id
  join public.cleaning_zones z on z.id = i.zone_id
  where auth.uid() is not null
    and (p_side is null or z.side = p_side)
    and a.date < (select today from bounds)
    and a.week_start >= public.cleaning_week_start((select today from bounds))
      - (greatest(1, least(coalesce(p_weeks, 12), 52)) - 1) * 7
  group by a.week_start
  order by a.week_start;
$$;

revoke all on function public.cleaning_store_trend(int, text) from public, anon, authenticated;
grant execute on function public.cleaning_store_trend(int, text) to authenticated;

-- Alert cursors for front of house ---------------------------------------------------
-- The once-a-day alert guards are now per side. Back of house keeps the old
-- job names; front of house gets "-foh". Without a starting row the first
-- hourly run after the deploy would send front of house a second copy of the
-- summary (and Saturday reminder) the old combined alert already covered
-- that day, so front of house starts where the combined one left off.

insert into public.job_cursors (job_name, last_event_at, updated_at)
select job_name || '-foh', last_event_at, now()
from public.job_cursors
where job_name in ('cleaning-daily-summary', 'cleaning-plan-reminder')
on conflict (job_name) do nothing;
