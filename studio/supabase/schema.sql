-- Ardelle Studio: database setup
-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run.
-- It is safe to run again.

-- 1. Team members, invites and roles -----------------------------------
-- >>> Put YOUR email address on the next line before running. <<<
-- That email becomes the first owner.
create or replace function public.first_owner_email() returns text
language sql immutable as $$ select lower('YOUR-EMAIL@example.com') $$;

create table if not exists public.team_members (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  name       text not null default '',
  role       text not null default 'staff' check (role in ('owner','staff')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- Owners invite people by email from the app's Team page.
create table if not exists public.invites (
  email      text primary key,
  name       text not null default '',
  role       text not null default 'staff' check (role in ('owner','staff')),
  invited_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);

create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where user_id = auth.uid() and active);
$$;
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from team_members where user_id = auth.uid() and active and role = 'owner');
$$;

-- Anyone can request a sign-in link, but only invited emails join the team.
-- Everyone else signs in to an empty "no access" screen and sees no data.
create or replace function public.join_if_invited(uid uuid, mail text) returns void
language plpgsql security definer set search_path = public as $$
declare inv record;
begin
  if lower(mail) = first_owner_email() then
    insert into team_members (user_id, email, name, role)
    values (uid, lower(mail), split_part(mail,'@',1), 'owner')
    on conflict (user_id) do update set role = 'owner', active = true;
    return;
  end if;
  select * into inv from invites where email = lower(mail);
  if found then
    insert into team_members (user_id, email, name, role)
    values (uid, lower(mail), coalesce(nullif(inv.name,''), split_part(mail,'@',1)), inv.role)
    on conflict (user_id) do update set role = excluded.role, active = true;
    delete from invites where email = lower(mail);
  end if;
end $$;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform join_if_invited(new.id, coalesce(new.email,''));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Refuse to create a login for anyone who hasn't been invited.
-- Uninvited emails get an error instead of a sign-in link.
create or replace function public.block_uninvited() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(coalesce(new.email,'')) = first_owner_email()
     or exists (select 1 from invites where email = lower(coalesce(new.email,''))) then
    return new;
  end if;
  raise exception 'not_invited: this email has not been invited to Ardelle Studio';
end $$;
drop trigger if exists block_uninvited on auth.users;
create trigger block_uninvited before insert on auth.users
  for each row execute function public.block_uninvited();

-- If the invited person already has a login, add them straight away.
create or replace function public.handle_new_invite() returns trigger
language plpgsql security definer set search_path = public as $$
declare u record;
begin
  new.email := lower(new.email);
  select id, email into u from auth.users where lower(email) = new.email;
  if found then
    insert into team_members (user_id, email, name, role)
    values (u.id, new.email, coalesce(nullif(new.name,''), split_part(new.email,'@',1)), new.role)
    on conflict (user_id) do update set role = excluded.role, active = true;
    return null; -- nothing left to wait for
  end if;
  return new;
end $$;
drop trigger if exists on_invite on public.invites;
create trigger on_invite before insert on public.invites
  for each row execute function public.handle_new_invite();

-- Catch up anyone who signed in before this script ran.
select join_if_invited(id, coalesce(email,'')) from auth.users;

-- 2. Business data ------------------------------------------------------
-- Each record is stored as JSON so the app can grow without schema changes.
create table if not exists public.invoices (
  id text primary key, data jsonb not null,
  created_by uuid references auth.users(id) default auth.uid(),
  updated_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.clients (
  id text primary key, data jsonb not null,
  updated_by uuid references auth.users(id) default auth.uid(),
  updated_at timestamptz not null default now()
);
create table if not exists public.catalog (
  id text primary key, data jsonb not null,
  updated_by uuid references auth.users(id) default auth.uid(),
  updated_at timestamptz not null default now()
);
create table if not exists public.settings (
  id text primary key, data jsonb not null,
  updated_by uuid references auth.users(id) default auth.uid(),
  updated_at timestamptz not null default now()
);

-- Who changed what is recorded by the database, not the browser.
create or replace function public.stamp() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['invoices','clients','catalog','settings'] loop
    execute format('drop trigger if exists stamp on public.%I', t);
    execute format('create trigger stamp before insert or update on public.%I for each row execute function public.stamp()', t);
  end loop;
end $$;

-- 3. Security rules (row level security) --------------------------------
alter table public.team_members enable row level security;
alter table public.invites      enable row level security;
alter table public.invoices     enable row level security;
alter table public.clients      enable row level security;
alter table public.catalog      enable row level security;
alter table public.settings     enable row level security;

do $$ declare t text; p record; begin
  foreach t in array array['team_members','invites','invoices','clients','catalog','settings'] loop
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
  end loop;
end $$;

-- Team list: everyone on the team can see it; only owners change it.
create policy "members read team"  on public.team_members for select using (is_member());
create policy "owners manage team" on public.team_members for all using (is_owner()) with check (is_owner());
create policy "owners manage invites" on public.invites for all using (is_owner()) with check (is_owner());

-- Invoices and clients: the whole team reads and writes; only owners delete.
create policy "members read"   on public.invoices for select using (is_member());
create policy "members add"    on public.invoices for insert with check (is_member());
create policy "members edit"   on public.invoices for update using (is_member()) with check (is_member());
create policy "owners delete"  on public.invoices for delete using (is_owner());

create policy "members read"   on public.clients for select using (is_member());
create policy "members add"    on public.clients for insert with check (is_member());
create policy "members edit"   on public.clients for update using (is_member()) with check (is_member());
create policy "owners delete"  on public.clients for delete using (is_owner());

-- Price list and business details: the whole team reads; only owners change.
create policy "members read"   on public.catalog for select using (is_member());
create policy "owners write"   on public.catalog for all using (is_owner()) with check (is_owner());
create policy "members read"   on public.settings for select using (is_member());
create policy "owners write"   on public.settings for all using (is_owner()) with check (is_owner());

-- 4. Live updates between teammates ------------------------------------
do $$ declare t text; begin
  foreach t in array array['invoices','clients','catalog','settings','team_members','invites'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- 5. Event planner and pricing ------------------------------------------
alter table public.team_members add column if not exists designation text not null default '';

create table if not exists public.events (
  id text primary key, data jsonb not null,
  created_by uuid references auth.users(id) default auth.uid(),
  updated_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.tasks (
  id text primary key, data jsonb not null,
  created_by uuid references auth.users(id) default auth.uid(),
  updated_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
do $$ declare t text; p record; begin
  foreach t in array array['events','tasks'] loop
    execute format('drop trigger if exists stamp on public.%I', t);
    execute format('create trigger stamp before insert or update on public.%I for each row execute function public.stamp()', t);
    execute format('alter table public.%I enable row level security', t);
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I', p.policyname, t);
    end loop;
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;
-- The whole team plans events and updates tasks; only owners delete an event.
create policy "members read"   on public.events for select using (is_member());
create policy "members add"    on public.events for insert with check (is_member());
create policy "members edit"   on public.events for update using (is_member()) with check (is_member());
create policy "owners delete"  on public.events for delete using (is_owner());
create policy "members all"    on public.tasks for all using (is_member()) with check (is_member());

-- Pricing calculator: cost breakdowns are owner-only.
create table if not exists public.costings (
  id text primary key, data jsonb not null,
  updated_by uuid references auth.users(id) default auth.uid(),
  updated_at timestamptz not null default now()
);
alter table public.costings enable row level security;
drop trigger if exists stamp on public.costings;
create trigger stamp before insert or update on public.costings for each row execute function public.stamp();
drop policy if exists "owners only" on public.costings;
create policy "owners only" on public.costings for all using (is_owner()) with check (is_owner());
do $$ begin
  alter publication supabase_realtime add table public.costings;
exception when duplicate_object then null; end $$;
