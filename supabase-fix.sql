-- Run once in Supabase SQL Editor to make admin checks safe from RLS recursion.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins
    where user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

drop policy if exists "Admins can manage people" on public.people;
create policy "Admins can manage people" on public.people
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins can manage relationships" on public.relationships;
create policy "Admins can manage relationships" on public.relationships
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins can manage photos" on public.photos;
create policy "Admins can manage photos" on public.photos
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins can upload family photos" on storage.objects;
create policy "Admins can upload family photos" on storage.objects
for insert to authenticated with check (bucket_id = 'family-photos' and public.is_admin());

drop policy if exists "Admins can update family photos" on storage.objects;
create policy "Admins can update family photos" on storage.objects
for update to authenticated using (bucket_id = 'family-photos' and public.is_admin())
with check (bucket_id = 'family-photos' and public.is_admin());

drop policy if exists "Admins can delete family photos" on storage.objects;
create policy "Admins can delete family photos" on storage.objects
for delete to authenticated using (bucket_id = 'family-photos' and public.is_admin());

-- Browser client access to the public tables.
grant select on public.people, public.relationships, public.photos to anon, authenticated;
grant select on public.admins to authenticated;
grant insert, update, delete on public.people, public.relationships, public.photos to authenticated;
