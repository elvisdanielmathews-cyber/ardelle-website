-- Ardelle Portal: event planner (events, tasks, team designations). Safe to run again.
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
