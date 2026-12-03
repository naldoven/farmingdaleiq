-- Cleaning: who owns each side's cleans, by weekday and half-day
-- (docs/CLEANING-PLAN.md "Miss owner", Naldo 2026-12-02).
--
-- A missed clean was owned by the shift leader on that day's posted Morning
-- or Closing Setup. The store has never posted a Setup, so all 479 misses to
-- date read "no owner", and one leader could not have owned both sides
-- anyway. Each side now has its own grid: Monday AM front of house is one
-- named leader, Monday AM back of house another. The day-end close stamps a
-- miss on the grid's owner for that side, weekday and half. A slot with
-- nobody set falls back to the posted Setup's shift leader, as before, and to
-- "no owner" when there is none.
--
-- Safe before the code deploys: nothing reads the table until the settings
-- screen ships, and with an empty grid the close behaves exactly as it did.

create table if not exists public.cleaning_shift_owners (
  side text not null check (side in ('foh', 'boh')),
  weekday int not null check (weekday between 1 and 6),
  half text not null check (half in ('am', 'pm')),
  -- on delete cascade: an owner whose profile is removed leaves the slot
  -- empty rather than blocking the removal.
  user_id uuid not null references public.profiles(id) on delete cascade,
  set_by uuid references public.profiles(id) default auth.uid(),
  set_at timestamptz not null default now(),
  primary key (side, weekday, half)
);

alter table public.cleaning_shift_owners enable row level security;

drop policy if exists cleaning_shift_owners_select on public.cleaning_shift_owners;
create policy cleaning_shift_owners_select on public.cleaning_shift_owners
  for select to authenticated
  using (public.has_permission('cleaning.complete') or public.can_plan_cleaning());

-- Role-level planners only (Location Manager, Director), the same rule as
-- the coordinator tag. A coordinator is herself a shift leader whose misses
-- count, so she must not be able to move her own slot to someone else just
-- before the close runs.
drop policy if exists cleaning_shift_owners_write on public.cleaning_shift_owners;
create policy cleaning_shift_owners_write on public.cleaning_shift_owners
  for all to authenticated
  using (public.has_permission('cleaning.plan'))
  with check (public.has_permission('cleaning.plan'));

-- Who set a slot, and when, is stamped here rather than taken from the
-- request: the column defaults only fill on insert, and changing an owner is
-- an update of the same row.
create or replace function public.cleaning_shift_owners_stamp()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.set_by := auth.uid();
  new.set_at := now();
  return new;
end;
$$;

revoke all on function public.cleaning_shift_owners_stamp() from public, anon, authenticated;

drop trigger if exists cleaning_shift_owners_stamp on public.cleaning_shift_owners;
create trigger cleaning_shift_owners_stamp
  before insert or update on public.cleaning_shift_owners
  for each row execute function public.cleaning_shift_owners_stamp();

-- Close past days -----------------------------------------------------------------
-- Same close as 20261026030000_cleaning_board.sql; only the owner changes.
-- An owner who has since been deactivated still gets the miss: the slot was
-- theirs on the day, and clearing it is the manager's job in settings.

create or replace function public.close_cleaning_days(p_today date)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  r record;
  v_open_today date := case when extract(isodow from p_today) = 7 then p_today + 1 else p_today end;
  v_carry date;
  v_missed int := 0;
  v_carried int := 0;
  v_n int;
begin
  for r in
    update public.cleaning_assignments a
       set status = 'missed',
           owner_user_id = coalesce(
             (
               select o.user_id
               from public.cleaning_shift_owners o
               where o.side = public.cleaning_item_side(a.item_id)
                 and o.weekday = extract(isodow from a.date)::int
                 and o.half = a.half
             ),
             (
               select s.shift_leader_id
               from public.setups s
               join public.day_parts d on d.id = s.day_part_id
               where s.date = a.date
                 and s.posted_at is not null
                 and d.name = case a.half when 'am' then 'Morning' else 'Closing' end
               order by s.posted_at desc
               limit 1
             )
           )
     where a.status = 'planned'
       and a.date < p_today
    returning a.id, a.item_id, a.date, a.half, a.origin
  loop
    v_missed := v_missed + 1;
    if r.origin <> 'carry_over' and exists (
      select 1
      from public.cleaning_items i
      join public.cleaning_zones z on z.id = i.zone_id
      where i.id = r.item_id and i.status = 'active' and z.active
    ) then
      v_carry := greatest(public.cleaning_next_open_day(r.date), v_open_today);
      insert into public.cleaning_weeks (week_start)
      values (public.cleaning_week_start(v_carry))
      on conflict (week_start) do nothing;
      insert into public.cleaning_assignments (week_start, item_id, date, half, origin, carried_from_id, created_by)
      values (public.cleaning_week_start(v_carry), r.item_id, v_carry, r.half, 'carry_over', r.id, null)
      on conflict (item_id, date, half) do nothing;
      get diagnostics v_n = row_count;
      v_carried := v_carried + v_n;
    end if;
  end loop;

  return jsonb_build_object('missed', v_missed, 'carried', v_carried);
end;
$$;

revoke all on function public.close_cleaning_days(date) from public, anon, authenticated;
grant execute on function public.close_cleaning_days(date) to service_role;
