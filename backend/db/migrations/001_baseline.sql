-- FreshLoop baseline schema. Applied to the Neon `production` branch on 2026-12-23.
-- Run as the database owner. Idempotence is not attempted: run once on an empty `public` schema.
--
-- Security model: every table has row-level security. The application connects as a login role that only
-- inherits `app_user`, and sets `app.user_id` (transaction-locally) to the signed-in user's id.

do $$ begin
  if exists (select 1 from information_schema.tables where table_schema = 'public') then
    raise exception 'public schema is not empty; aborting';
  end if;
  if not exists (select 1 from pg_roles where rolname = 'app_user') then
    create role app_user nologin noinherit;
  end if;
end $$;

create type household_role as enum ('viewer', 'member', 'admin', 'owner');
create type expiry_source as enum ('printed', 'ai_estimated', 'manual');
create type food_status as enum ('active', 'used', 'wasted');
create type notify_channel as enum ('email', 'push');

create or replace function app_user_id() returns uuid language sql stable as
  $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;
create or replace function set_updated_at() returns trigger language plpgsql as
  $$ begin new.updated_at = now(); return new; end $$;
create or replace function household_role_rank(r household_role) returns int language sql immutable as
  $$ select case r when 'viewer' then 1 when 'member' then 2 when 'admin' then 3 when 'owner' then 4 end $$;

-- Households and membership --------------------------------------------------------------------------------
create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  created_by uuid references neon_auth."user"(id) on delete set null,
  created_at timestamptz not null default now()
);
create table household_members (
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references neon_auth."user"(id) on delete cascade,
  role household_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index on household_members (user_id);

create or replace function has_household_role(hid uuid, min_role household_role) returns boolean
  language sql stable security definer set search_path = public as
  $$ select exists (select 1 from household_members m where m.household_id = hid and m.user_id = app_user_id()
       and household_role_rank(m.role) >= household_role_rank(min_role)) $$;
create or replace function my_households(min_role household_role) returns setof uuid
  language sql stable security definer set search_path = public rows 20 as
  $$ select household_id from household_members where user_id = app_user_id()
       and household_role_rank(role) >= household_role_rank(min_role) $$;

create or replace function add_creator_as_owner() returns trigger language plpgsql security definer
  set search_path = public as
  $$ begin insert into household_members (household_id, user_id, role) values (new.id, new.created_by, 'owner'); return new; end $$;
create trigger households_add_owner after insert on households for each row execute function add_creator_as_owner();

create or replace function protect_last_owner() returns trigger language plpgsql security definer
  set search_path = public as $$
begin
  if old.role = 'owner' and (tg_op = 'DELETE' or new.role <> 'owner')
     and exists (select 1 from households h where h.id = old.household_id)
     and not exists (select 1 from household_members m where m.household_id = old.household_id
                      and m.role = 'owner' and m.user_id <> old.user_id) then
    raise exception 'A household must keep at least one owner';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger members_keep_owner before update or delete on household_members
  for each row execute function protect_last_owner();

create table household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  email text not null,
  role household_role not null default 'member' check (role <> 'owner'),
  token text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  invited_by uuid references neon_auth."user"(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz
);
create index on household_invites (household_id);

create or replace function accept_invite(p_token text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare inv household_invites; uemail text;
begin
  if app_user_id() is null then raise exception 'Not authenticated'; end if;
  select email into uemail from neon_auth."user" where id = app_user_id();
  select * into inv from household_invites
    where token = p_token and accepted_at is null and expires_at > now() for update;
  if not found then raise exception 'Invalid or expired invite'; end if;
  if lower(inv.email) <> lower(uemail) then raise exception 'Invite was issued to a different email'; end if;
  insert into household_members (household_id, user_id, role) values (inv.household_id, app_user_id(), inv.role)
    on conflict (household_id, user_id) do nothing;
  update household_invites set accepted_at = now() where id = inv.id;
  return inv.household_id;
end $$;

create or replace function create_household(p_name text) returns uuid
  language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if app_user_id() is null then raise exception 'Not authenticated'; end if;
  insert into households(name, created_by) values (p_name, app_user_id()) returning id into hid;
  return hid;
end $$;

-- Inventory ------------------------------------------------------------------------------------------------
create table waste_reasons (
  id uuid primary key default gen_random_uuid(),
  household_id uuid references households(id) on delete cascade,   -- null = built-in default
  label text not null check (length(trim(label)) > 0),
  created_at timestamptz not null default now(),
  unique nulls not distinct (household_id, label)
);
insert into waste_reasons (household_id, label) values
  (null, 'Expired'), (null, 'Spoiled early'), (null, 'Leftovers uneaten'),
  (null, 'Bought too much'), (null, 'Cooked too much'), (null, 'Forgot about it');

create table food_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  added_by uuid references neon_auth."user"(id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  quantity numeric(10,2) not null default 1 check (quantity >= 0),
  unit text,
  category text,
  storage_location text check (storage_location in ('fridge', 'freezer', 'pantry', 'other')),
  purchased_on date,
  expires_on date,
  expiry_source expiry_source,
  expiry_confidence numeric(3,2) check (expiry_confidence between 0 and 1),
  status food_status not null default 'active',
  resolved_at timestamptz,
  waste_reason_id uuid references waste_reasons(id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expiry_date_has_source check ((expires_on is null) = (expiry_source is null)),
  constraint confidence_only_for_ai check (expiry_confidence is null or expiry_source = 'ai_estimated'),
  constraint waste_reason_iff_wasted check ((status = 'wasted') = (waste_reason_id is not null)),
  constraint resolved_iff_not_active check ((status = 'active') = (resolved_at is null))
);
create index on food_items (household_id, expires_on) where status = 'active';
create trigger food_items_updated before update on food_items for each row execute function set_updated_at();

create table notification_preferences (
  user_id uuid not null references neon_auth."user"(id) on delete cascade,
  household_id uuid not null references households(id) on delete cascade,
  channel_email boolean not null default true,
  channel_push boolean not null default false,
  days_before_expiry int not null default 3 check (days_before_expiry between 0 and 60),
  daily_digest_time time not null default '08:00',
  quiet_hours_start time,
  quiet_hours_end time,
  timezone text not null default 'UTC',
  notify_shopping_updates boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, household_id)
);
create table reminders (
  id uuid primary key default gen_random_uuid(),
  food_item_id uuid not null references food_items(id) on delete cascade,
  user_id uuid not null references neon_auth."user"(id) on delete cascade,
  remind_at timestamptz not null,
  channel notify_channel not null,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  unique (food_item_id, user_id, channel, remind_at)
);
create index on reminders (remind_at) where sent_at is null;
create index on reminders (user_id);

-- Recipes and shopping lists -------------------------------------------------------------------------------
create table recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  created_by uuid references neon_auth."user"(id) on delete set null,
  title text not null check (length(trim(title)) > 0),
  instructions text,
  servings int check (servings > 0),
  created_at timestamptz not null default now()
);
create index on recipes (household_id);
create table recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references recipes(id) on delete cascade,
  name text not null, quantity numeric(10,2), unit text
);
create index on recipe_ingredients (recipe_id);
create table shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  created_by uuid references neon_auth."user"(id) on delete set null,
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);
create index on shopping_lists (household_id);
create table shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references shopping_lists(id) on delete cascade,
  added_by uuid references neon_auth."user"(id) on delete set null,
  name text not null,
  quantity numeric(10,2) not null default 1,
  unit text,
  checked boolean not null default false,
  checked_by uuid references neon_auth."user"(id) on delete set null
);
create index on shopping_list_items (list_id);

-- Row-level security ---------------------------------------------------------------------------------------
alter table households enable row level security;
alter table household_members enable row level security;
alter table household_invites enable row level security;
alter table waste_reasons enable row level security;
alter table food_items enable row level security;
alter table notification_preferences enable row level security;
alter table reminders enable row level security;
alter table recipes enable row level security;
alter table recipe_ingredients enable row level security;
alter table shopping_lists enable row level security;
alter table shopping_list_items enable row level security;

create policy h_sel on households for select to app_user using (id in (select my_households('viewer')));
create policy h_upd on households for update to app_user using (id in (select my_households('admin'))) with check (has_household_role(id, 'admin'));
create policy h_del on households for delete to app_user using (id in (select my_households('owner')));

create policy hm_sel on household_members for select to app_user using (household_id in (select my_households('viewer')));
create policy hm_ins on household_members for insert to app_user with check (has_household_role(household_id, 'admin') and (role <> 'owner' or has_household_role(household_id, 'owner')));
create policy hm_upd on household_members for update to app_user
  using (household_id in (select my_households('admin')) and (role <> 'owner' or has_household_role(household_id, 'owner')))
  with check (has_household_role(household_id, 'admin') and (role <> 'owner' or has_household_role(household_id, 'owner')));
create policy hm_del on household_members for delete to app_user
  using (user_id = app_user_id() or (household_id in (select my_households('admin')) and (role <> 'owner' or has_household_role(household_id, 'owner'))));

create policy inv_all on household_invites for all to app_user
  using (household_id in (select my_households('admin')))
  with check (has_household_role(household_id, 'admin') and invited_by = app_user_id());

create policy wr_sel on waste_reasons for select to app_user using (household_id is null or household_id in (select my_households('viewer')));
create policy wr_ins on waste_reasons for insert to app_user with check (household_id is not null and has_household_role(household_id, 'admin'));
create policy wr_upd on waste_reasons for update to app_user using (household_id in (select my_households('admin'))) with check (household_id is not null and has_household_role(household_id, 'admin'));
create policy wr_del on waste_reasons for delete to app_user using (household_id in (select my_households('admin')));

create policy fi_sel on food_items for select to app_user using (household_id in (select my_households('viewer')));
create policy fi_ins on food_items for insert to app_user with check (
  has_household_role(household_id, 'member') and added_by = app_user_id()
  and (waste_reason_id is null or exists (select 1 from waste_reasons w where w.id = waste_reason_id and (w.household_id is null or w.household_id = food_items.household_id))));
create policy fi_upd on food_items for update to app_user using (household_id in (select my_households('member'))) with check (
  has_household_role(household_id, 'member')
  and (waste_reason_id is null or exists (select 1 from waste_reasons w where w.id = waste_reason_id and (w.household_id is null or w.household_id = food_items.household_id))));
create policy fi_del on food_items for delete to app_user using (household_id in (select my_households('admin')));

create policy np_all on notification_preferences for all to app_user
  using (user_id = app_user_id() and household_id in (select my_households('viewer')))
  with check (user_id = app_user_id() and has_household_role(household_id, 'viewer'));
create policy rem_all on reminders for all to app_user
  using (user_id = app_user_id())
  with check (user_id = app_user_id() and exists (select 1 from food_items f where f.id = food_item_id and has_household_role(f.household_id, 'viewer')));

create policy rec_sel on recipes for select to app_user using (household_id in (select my_households('viewer')));
create policy rec_ins on recipes for insert to app_user with check (has_household_role(household_id, 'member') and created_by = app_user_id());
create policy rec_upd on recipes for update to app_user using (household_id in (select my_households('member'))) with check (has_household_role(household_id, 'member'));
create policy rec_del on recipes for delete to app_user using (household_id in (select my_households('admin')));
create policy ri_sel on recipe_ingredients for select to app_user using (recipe_id in (select id from recipes where household_id in (select my_households('viewer'))));
create policy ri_mod on recipe_ingredients for all to app_user
  using (recipe_id in (select id from recipes where household_id in (select my_households('member'))))
  with check (exists (select 1 from recipes r where r.id = recipe_id and has_household_role(r.household_id, 'member')));
create policy sl_sel on shopping_lists for select to app_user using (household_id in (select my_households('viewer')));
create policy sl_ins on shopping_lists for insert to app_user with check (has_household_role(household_id, 'member') and created_by = app_user_id());
create policy sl_upd on shopping_lists for update to app_user using (household_id in (select my_households('member'))) with check (has_household_role(household_id, 'member'));
create policy sl_del on shopping_lists for delete to app_user using (household_id in (select my_households('admin')));
create policy sli_sel on shopping_list_items for select to app_user using (list_id in (select id from shopping_lists where household_id in (select my_households('viewer'))));
create policy sli_mod on shopping_list_items for all to app_user
  using (list_id in (select id from shopping_lists where household_id in (select my_households('member'))))
  with check (exists (select 1 from shopping_lists l where l.id = list_id and has_household_role(l.household_id, 'member')));

-- Privileges -----------------------------------------------------------------------------------------------
revoke all on all tables in schema public from public;
revoke execute on all functions in schema public from public;
grant usage on schema public to app_user;
grant usage on schema neon_auth to app_user;
grant select, insert, update, delete on households, household_members, household_invites, waste_reasons, food_items,
  notification_preferences, reminders, recipes, recipe_ingredients, shopping_lists, shopping_list_items to app_user;
revoke insert on households from app_user;   -- households are created only through create_household()
grant execute on function app_user_id(), has_household_role(uuid, household_role), my_households(household_role),
  household_role_rank(household_role), accept_invite(text), create_household(text) to app_user;

-- The login role (freshloop_app) is created in the Neon console or API, then linked and stripped of direct grants:
--   grant app_user to freshloop_app with inherit true, set false;
--   revoke all on all tables in schema public from freshloop_app;
--   alter default privileges for role neondb_owner in schema public revoke all on tables from freshloop_app;
