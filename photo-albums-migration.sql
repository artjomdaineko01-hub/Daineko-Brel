-- Фотоальбомы для Daineko & Brel. Выполнить один раз в Supabase SQL Editor.
create table if not exists public.photo_albums (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

alter table public.photos
  add column if not exists album_id uuid references public.photo_albums(id) on delete set null;

alter table public.photo_albums enable row level security;

drop policy if exists "Public can view photo albums" on public.photo_albums;
create policy "Public can view photo albums" on public.photo_albums
  for select to anon, authenticated using (true);

drop policy if exists "Admins can manage photo albums" on public.photo_albums;
create policy "Admins can manage photo albums" on public.photo_albums
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select on public.photo_albums to anon, authenticated;
grant insert, update, delete on public.photo_albums to authenticated;
grant select, insert, update, delete on public.photos to authenticated;
