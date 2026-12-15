-- CY.OS database. Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists public.docs (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint docs_size check (pg_column_size(data) < 2000000)
);
alter table public.docs enable row level security;
drop policy if exists "own docs" on public.docs;
create policy "own docs" on public.docs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.assets (
  id           uuid primary key,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  content_type text,
  size_bytes   bigint not null default 0,
  created_at   timestamptz not null default now()
);
alter table public.assets enable row level security;
drop policy if exists "own assets" on public.assets;
create policy "own assets" on public.assets for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- private file storage: each user can only touch the folder named after their own id
insert into storage.buckets (id, name, public, file_size_limit)
values ('cyos-files', 'cyos-files', false, 33554432)
on conflict (id) do update set public = false, file_size_limit = 33554432;

drop policy if exists "own files" on storage.objects;
create policy "own files" on storage.objects for all to authenticated
  using (bucket_id = 'cyos-files' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'cyos-files' and (storage.foldername(name))[1] = auth.uid()::text);

-- live updates between your devices
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

create or replace function public.touch() returns trigger language plpgsql as
$$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before update on public.docs for each row execute function public.touch();
