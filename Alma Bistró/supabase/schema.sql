create extension if not exists pgcrypto;

do $$
begin
  if not exists (
    select 1
    from pg_type
    where typname = 'capacity_mode'
  ) then
    create type capacity_mode as enum ('fixed_tables', 'seat_pool');
  end if;

  if not exists (
    select 1
    from pg_type
    where typname = 'reservation_status'
  ) then
    create type reservation_status as enum (
      'pending',
      'confirmed',
      'cancelled'
    );
  end if;

  if not exists (
    select 1
    from pg_type
    where typname = 'table_assignment_mode'
  ) then
    create type table_assignment_mode as enum (
      'exact_table',
      'adjacent_combination'
    );
  end if;
end
$$;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create or replace function public.generate_confirmation_code()
returns text
language sql
as $$
  select upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 10));
$$;

create table if not exists public.restaurant_settings (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique default 'default',
  restaurant_name text not null,
  timezone text not null default 'America/Argentina/Buenos_Aires',
  capacity_mode capacity_mode not null default 'fixed_tables',
  table_assignment_mode table_assignment_mode not null default 'exact_table',
  min_party_size integer not null default 1 check (min_party_size >= 1),
  max_party_size integer not null default 8 check (max_party_size >= min_party_size),
  max_online_party_size integer not null default 10 check (max_online_party_size >= 1),
  max_covers_per_slot integer check (max_covers_per_slot is null or max_covers_per_slot >= 1),
  slot_interval_minutes integer not null default 30 check (slot_interval_minutes between 5 and 240),
  default_reservation_duration_minutes integer not null default 120 check (default_reservation_duration_minutes between 30 and 480),
  reservation_grace_period_minutes integer not null default 30 check (reservation_grace_period_minutes between 0 and 240),
  booking_window_days integer not null default 60 check (booking_window_days between 1 and 365),
  same_day_cutoff_minutes integer not null default 120 check (same_day_cutoff_minutes between 0 and 1440),
  cancellation_cutoff_hours integer not null default 6 check (cancellation_cutoff_hours between 0 and 168),
  confirmation_required boolean not null default false,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table if exists public.restaurant_settings
  add column if not exists table_assignment_mode table_assignment_mode not null default 'exact_table';

alter table if exists public.restaurant_settings
  add column if not exists max_online_party_size integer not null default 10;

alter table if exists public.restaurant_settings
  add column if not exists reservation_grace_period_minutes integer not null default 30;

alter table if exists public.restaurant_settings
  drop constraint if exists restaurant_settings_max_online_party_size_check;

alter table if exists public.restaurant_settings
  add constraint restaurant_settings_max_online_party_size_check
    check (max_online_party_size >= 1);

alter table if exists public.restaurant_settings
  drop constraint if exists restaurant_settings_reservation_grace_period_minutes_check;

alter table if exists public.restaurant_settings
  add constraint restaurant_settings_reservation_grace_period_minutes_check
    check (reservation_grace_period_minutes between 0 and 240);

create table if not exists public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  settings_id uuid not null references public.restaurant_settings(id) on delete cascade,
  label text,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  is_active boolean not null default true,
  start_time time not null,
  end_time time not null,
  last_seating_time time,
  party_size_min integer check (party_size_min is null or party_size_min >= 1),
  party_size_max integer check (
    party_size_max is null
    or party_size_min is null
    or party_size_max >= party_size_min
  ),
  capacity_mode capacity_mode,
  max_covers_per_slot integer check (max_covers_per_slot is null or max_covers_per_slot >= 1),
  slot_interval_minutes integer check (slot_interval_minutes is null or slot_interval_minutes between 5 and 240),
  reservation_duration_minutes integer check (
    reservation_duration_minutes is null
    or reservation_duration_minutes between 30 and 480
  ),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint availability_rules_time_order check (end_time > start_time),
  constraint availability_rules_last_seating check (
    last_seating_time is null
    or (last_seating_time >= start_time and last_seating_time <= end_time)
  )
);

create table if not exists public.availability_overrides (
  id uuid primary key default gen_random_uuid(),
  settings_id uuid not null references public.restaurant_settings(id) on delete cascade,
  label text,
  service_date date not null,
  is_closed boolean not null default false,
  start_time time,
  end_time time,
  last_seating_time time,
  party_size_min integer check (party_size_min is null or party_size_min >= 1),
  party_size_max integer check (
    party_size_max is null
    or party_size_min is null
    or party_size_max >= party_size_min
  ),
  capacity_mode capacity_mode,
  max_covers_per_slot integer check (max_covers_per_slot is null or max_covers_per_slot >= 1),
  slot_interval_minutes integer check (slot_interval_minutes is null or slot_interval_minutes between 5 and 240),
  reservation_duration_minutes integer check (
    reservation_duration_minutes is null
    or reservation_duration_minutes between 30 and 480
  ),
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint availability_overrides_unique_day unique (settings_id, service_date),
  constraint availability_overrides_window_shape check (
    (is_closed and start_time is null and end_time is null and last_seating_time is null)
    or (
      not is_closed
      and start_time is not null
      and end_time is not null
      and end_time > start_time
      and (
        last_seating_time is null
        or (last_seating_time >= start_time and last_seating_time <= end_time)
      )
    )
  )
);

create table if not exists public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  settings_id uuid not null references public.restaurant_settings(id) on delete cascade,
  name text not null,
  location text,
  seats_min integer not null check (seats_min >= 1),
  seats_max integer not null check (seats_max >= seats_min),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  combinable_group text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint restaurant_tables_id_settings_unique unique (id, settings_id),
  constraint restaurant_tables_unique_name unique (settings_id, name)
);

create table if not exists public.restaurant_floors (
  id uuid primary key default gen_random_uuid(),
  settings_id uuid not null references public.restaurant_settings(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  width integer not null default 1200 check (width >= 400),
  height integer not null default 820 check (height >= 300),
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint restaurant_floors_unique_name unique (settings_id, name)
);

create table if not exists public.floor_plan_items (
  id uuid primary key default gen_random_uuid(),
  settings_id uuid not null references public.restaurant_settings(id) on delete cascade,
  floor_id uuid not null references public.restaurant_floors(id) on delete cascade,
  table_id uuid references public.restaurant_tables(id) on delete cascade,
  type text not null check (type in ('table', 'wall')),
  label text,
  x numeric(10, 2) not null default 0,
  y numeric(10, 2) not null default 0,
  width numeric(10, 2) not null check (width > 0),
  height numeric(10, 2) not null check (height > 0),
  rotation numeric(10, 2) not null default 0,
  z_index integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint floor_plan_items_table_type_check check (
    (type = 'table' and table_id is not null)
    or (type = 'wall' and table_id is null)
  ),
  constraint floor_plan_items_unique_table unique (table_id)
);

create table if not exists public.reservations (
  id uuid primary key default gen_random_uuid(),
  settings_id uuid not null references public.restaurant_settings(id) on delete restrict,
  confirmation_code text not null unique default public.generate_confirmation_code(),
  status reservation_status not null default 'pending',
  service_date date not null,
  service_time time not null,
  party_size integer not null check (party_size >= 1),
  guest_name text not null,
  guest_email text not null,
  guest_phone text,
  special_requests text,
  internal_notes text,
  source text not null default 'website',
  quoted_duration_minutes integer check (
    quoted_duration_minutes is null
    or quoted_duration_minutes between 30 and 480
  ),
  hold_expires_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint reservations_id_settings_unique unique (id, settings_id)
);

create table if not exists public.reservation_table_assignments (
  id uuid primary key default gen_random_uuid(),
  settings_id uuid not null references public.restaurant_settings(id) on delete cascade,
  reservation_id uuid not null,
  table_id uuid,
  table_name_snapshot text,
  assigned_guest_count integer check (assigned_guest_count is null or assigned_guest_count >= 1),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint reservation_table_assignments_reservation_fk
    foreign key (reservation_id, settings_id)
    references public.reservations(id, settings_id)
    on delete cascade,
  constraint reservation_table_assignments_table_fk
    foreign key (table_id, settings_id)
    references public.restaurant_tables(id, settings_id)
    on delete restrict,
  constraint reservation_table_assignments_unique_pair unique (reservation_id, table_id)
);

create table if not exists public.table_availability_overrides (
  id uuid primary key default gen_random_uuid(),
  settings_id uuid not null references public.restaurant_settings(id) on delete cascade,
  table_id uuid not null,
  service_date date not null,
  start_time time not null,
  end_time time not null,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint table_availability_overrides_time_order check (end_time > start_time),
  constraint table_availability_overrides_unique_window unique (settings_id, table_id, service_date, start_time, end_time),
  constraint table_availability_overrides_table_fk
    foreign key (table_id, settings_id)
    references public.restaurant_tables(id, settings_id)
    on delete cascade
);

alter table if exists public.reservation_table_assignments
  add column if not exists settings_id uuid;

alter table if exists public.reservation_table_assignments
  add column if not exists table_name_snapshot text;

alter table if exists public.reservation_table_assignments
  alter column table_id drop not null;

do $$
begin
  update public.reservation_table_assignments assignment
  set settings_id = reservation_match.settings_id
  from public.reservations reservation_match
  where assignment.settings_id is null
    and assignment.reservation_id = reservation_match.id;

  if exists (
    select 1
    from public.reservation_table_assignments assignment
    join public.reservations reservation_match
      on reservation_match.id = assignment.reservation_id
    join public.restaurant_tables table_match
      on table_match.id = assignment.table_id
    where reservation_match.settings_id <> table_match.settings_id
  ) then
    raise exception
      'reservation_table_assignments contains reservation/table pairs across different settings rows';
  end if;

  update public.reservation_table_assignments assignment
  set settings_id = table_match.settings_id
  from public.restaurant_tables table_match
  where assignment.settings_id is null
    and assignment.table_id = table_match.id;

  if exists (
    select 1
    from public.reservation_table_assignments
    where settings_id is null
  ) then
    raise exception
      'reservation_table_assignments.settings_id could not be backfilled for one or more rows';
  end if;
end
$$;

update public.reservation_table_assignments assignment
set table_name_snapshot = coalesce(assignment.table_name_snapshot, table_match.name)
from public.restaurant_tables table_match
where assignment.table_id = table_match.id
  and assignment.table_name_snapshot is null;

alter table if exists public.reservation_table_assignments
  alter column settings_id set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'availability_overrides_unique_day'
      and conrelid = 'public.availability_overrides'::regclass
  ) then
    alter table public.availability_overrides
      add constraint availability_overrides_unique_day
        unique (settings_id, service_date);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'restaurant_tables_id_settings_unique'
      and conrelid = 'public.restaurant_tables'::regclass
  ) then
    alter table public.restaurant_tables
      add constraint restaurant_tables_id_settings_unique
        unique (id, settings_id);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'reservations_id_settings_unique'
      and conrelid = 'public.reservations'::regclass
  ) then
    alter table public.reservations
      add constraint reservations_id_settings_unique
        unique (id, settings_id);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'reservation_table_assignments_settings_fk'
      and conrelid = 'public.reservation_table_assignments'::regclass
  ) then
    alter table public.reservation_table_assignments
      add constraint reservation_table_assignments_settings_fk
        foreign key (settings_id)
        references public.restaurant_settings(id)
        on delete cascade;
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'reservation_table_assignments_reservation_fk'
      and conrelid = 'public.reservation_table_assignments'::regclass
  ) then
    alter table public.reservation_table_assignments
      add constraint reservation_table_assignments_reservation_fk
        foreign key (reservation_id, settings_id)
        references public.reservations(id, settings_id)
        on delete cascade;
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'reservation_table_assignments_table_fk'
      and conrelid = 'public.reservation_table_assignments'::regclass
  ) then
    alter table public.reservation_table_assignments
      add constraint reservation_table_assignments_table_fk
        foreign key (table_id, settings_id)
        references public.restaurant_tables(id, settings_id)
        on delete restrict;
  end if;
end
$$;

create index if not exists availability_rules_lookup_idx
  on public.availability_rules (settings_id, day_of_week)
  where is_active = true;

create index if not exists availability_overrides_lookup_idx
  on public.availability_overrides (settings_id, service_date);

create index if not exists restaurant_tables_active_idx
  on public.restaurant_tables (settings_id, is_active, sort_order, seats_max);

create index if not exists restaurant_floors_lookup_idx
  on public.restaurant_floors (settings_id, is_active, sort_order);

create index if not exists floor_plan_items_floor_idx
  on public.floor_plan_items (settings_id, floor_id, z_index);

create index if not exists reservations_service_idx
  on public.reservations (settings_id, service_date, service_time);

create index if not exists reservations_status_service_idx
  on public.reservations (status, service_date, service_time);

create index if not exists reservations_guest_email_idx
  on public.reservations (guest_email);

create index if not exists reservation_table_assignments_reservation_idx
  on public.reservation_table_assignments (reservation_id);

create index if not exists reservation_table_assignments_table_idx
  on public.reservation_table_assignments (table_id);

create index if not exists table_availability_overrides_lookup_idx
  on public.table_availability_overrides (settings_id, service_date, table_id);

drop trigger if exists set_restaurant_settings_updated_at on public.restaurant_settings;
create trigger set_restaurant_settings_updated_at
before update on public.restaurant_settings
for each row
execute function public.set_updated_at();

drop trigger if exists set_availability_rules_updated_at on public.availability_rules;
create trigger set_availability_rules_updated_at
before update on public.availability_rules
for each row
execute function public.set_updated_at();

drop trigger if exists set_availability_overrides_updated_at on public.availability_overrides;
create trigger set_availability_overrides_updated_at
before update on public.availability_overrides
for each row
execute function public.set_updated_at();

drop trigger if exists set_restaurant_tables_updated_at on public.restaurant_tables;
create trigger set_restaurant_tables_updated_at
before update on public.restaurant_tables
for each row
execute function public.set_updated_at();

drop trigger if exists set_restaurant_floors_updated_at on public.restaurant_floors;
create trigger set_restaurant_floors_updated_at
before update on public.restaurant_floors
for each row
execute function public.set_updated_at();

drop trigger if exists set_floor_plan_items_updated_at on public.floor_plan_items;
create trigger set_floor_plan_items_updated_at
before update on public.floor_plan_items
for each row
execute function public.set_updated_at();

drop trigger if exists set_reservations_updated_at on public.reservations;
create trigger set_reservations_updated_at
before update on public.reservations
for each row
execute function public.set_updated_at();

drop trigger if exists set_reservation_table_assignments_updated_at on public.reservation_table_assignments;
create trigger set_reservation_table_assignments_updated_at
before update on public.reservation_table_assignments
for each row
execute function public.set_updated_at();

drop trigger if exists set_table_availability_overrides_updated_at on public.table_availability_overrides;
create trigger set_table_availability_overrides_updated_at
before update on public.table_availability_overrides
for each row
execute function public.set_updated_at();

insert into public.restaurant_settings (
  slug,
  restaurant_name,
  timezone,
  capacity_mode,
  table_assignment_mode,
  min_party_size,
  max_party_size,
  max_online_party_size,
  max_covers_per_slot,
  slot_interval_minutes,
  default_reservation_duration_minutes,
  reservation_grace_period_minutes,
  booking_window_days,
  same_day_cutoff_minutes,
  cancellation_cutoff_hours,
  confirmation_required,
  notes
)
values (
  'default',
  'Alma Bistro',
  'America/Argentina/Buenos_Aires',
  'fixed_tables',
  'exact_table',
  1,
  10,
  10,
  32,
  30,
  120,
  30,
  60,
  120,
  6,
  false,
  'Seed settings row for local development and staging.'
)
on conflict (slug) do update
set
  restaurant_name = excluded.restaurant_name,
  timezone = excluded.timezone,
  capacity_mode = excluded.capacity_mode,
  table_assignment_mode = excluded.table_assignment_mode,
  min_party_size = excluded.min_party_size,
  max_party_size = excluded.max_party_size,
  max_online_party_size = excluded.max_online_party_size,
  max_covers_per_slot = excluded.max_covers_per_slot,
  slot_interval_minutes = excluded.slot_interval_minutes,
  default_reservation_duration_minutes = excluded.default_reservation_duration_minutes,
  reservation_grace_period_minutes = excluded.reservation_grace_period_minutes,
  booking_window_days = excluded.booking_window_days,
  same_day_cutoff_minutes = excluded.same_day_cutoff_minutes,
  cancellation_cutoff_hours = excluded.cancellation_cutoff_hours,
  confirmation_required = excluded.confirmation_required,
  notes = excluded.notes;

with settings as (
  select id
  from public.restaurant_settings
  where slug = 'default'
)
insert into public.availability_rules (
  settings_id,
  label,
  day_of_week,
  is_active,
  start_time,
  end_time,
  last_seating_time,
  party_size_min,
  party_size_max,
  capacity_mode,
  max_covers_per_slot,
  slot_interval_minutes,
  reservation_duration_minutes
)
select
  settings.id,
  seed.label,
  seed.day_of_week,
  seed.is_active,
  seed.start_time,
  seed.end_time,
  seed.last_seating_time,
  seed.party_size_min,
  seed.party_size_max,
  seed.capacity_mode::capacity_mode,
  seed.max_covers_per_slot,
  seed.slot_interval_minutes,
  seed.reservation_duration_minutes
from settings
cross join (
  values
    ('Dinner', 2, true, time '19:30', time '23:30', time '22:30', 1, 8, 'fixed_tables', 24, 30, 120),
    ('Dinner', 3, true, time '19:30', time '23:30', time '22:30', 1, 8, 'fixed_tables', 24, 30, 120),
    ('Dinner', 4, true, time '19:30', time '23:30', time '22:30', 1, 10, 'fixed_tables', 28, 30, 120),
    ('Dinner', 5, true, time '19:30', time '23:59', time '23:00', 1, 10, 'fixed_tables', 32, 30, 120),
    ('Dinner', 6, true, time '19:30', time '23:59', time '23:00', 1, 10, 'fixed_tables', 32, 30, 120),
    ('Brunch', 0, true, time '12:30', time '16:00', time '14:30', 1, 6, 'fixed_tables', 18, 30, 90)
) as seed (
  label,
  day_of_week,
  is_active,
  start_time,
  end_time,
  last_seating_time,
  party_size_min,
  party_size_max,
  capacity_mode,
  max_covers_per_slot,
  slot_interval_minutes,
  reservation_duration_minutes
)
where not exists (
  select 1
  from public.availability_rules existing
  where existing.settings_id = settings.id
    and existing.day_of_week = seed.day_of_week
    and existing.start_time = seed.start_time
    and existing.end_time = seed.end_time
);

with settings as (
  select id
  from public.restaurant_settings
  where slug = 'default'
)
insert into public.restaurant_tables (
  settings_id,
  name,
  location,
  seats_min,
  seats_max,
  sort_order,
  is_active,
  combinable_group
)
select
  settings.id,
  seed.name,
  seed.location,
  seed.seats_min,
  seed.seats_max,
  seed.sort_order,
  seed.is_active,
  seed.combinable_group
from settings
cross join (
  values
    ('Mesa 1', 'Salon principal', 2, 2, 10, true, null),
    ('Mesa 2', 'Salon principal', 2, 2, 20, true, null),
    ('Mesa 3', 'Salon principal', 2, 4, 30, true, 'window-banquette'),
    ('Mesa 4', 'Salon principal', 2, 4, 40, true, 'window-banquette'),
    ('Mesa 5', 'Patio', 4, 4, 50, true, null),
    ('Mesa 6', 'Patio', 4, 6, 60, true, null),
    ('Mesa 7', 'Barra', 1, 2, 70, true, null),
    ('Mesa 8', 'Privado', 6, 10, 80, true, 'private-room')
) as seed (
  name,
  location,
  seats_min,
  seats_max,
  sort_order,
  is_active,
  combinable_group
)
on conflict (settings_id, name) do update
set
  location = excluded.location,
  seats_min = excluded.seats_min,
  seats_max = excluded.seats_max,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active,
  combinable_group = excluded.combinable_group;

update public.restaurant_settings
set
  table_assignment_mode = coalesce(table_assignment_mode, 'exact_table'::table_assignment_mode),
  max_online_party_size = greatest(coalesce(max_online_party_size, 10), 1),
  reservation_grace_period_minutes = greatest(coalesce(reservation_grace_period_minutes, 30), 0)
where slug = 'default';
