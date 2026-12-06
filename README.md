# Daineko & Brel family archive

Static GitHub Pages website connected to Supabase.

## Pages
- `index.html` — public photo gallery
- `tree.html` — public family tree
- `admin.html` — sign-in and private management interface

## Setup
1. In Supabase SQL Editor, run `supabase-fix.sql` once. It replaces the administrator policies with a SECURITY DEFINER check and grants the needed browser roles.
2. In Authentication → Users, ensure the administrator account exists and is confirmed. Its UUID must be present in `public.admins`.
3. In Storage, keep the `family-photos` bucket public. Upload/update/delete remain restricted by storage policies.
4. Upload all project files to the root of the GitHub Pages repository.
5. Open `/admin.html` on the published site and sign in with the Supabase Auth email and password.

`config.js` contains only the Supabase Project URL and Publishable key. These are browser-visible credentials, not secrets. Never put a `service_role` or secret key in this project. Keep RLS enabled.

Only publish information and photographs that the family has agreed to share publicly. GitHub Pages and the public photo bucket make public content accessible to anyone with the site URL.


Новое: в форме человека можно выбрать супруга/супругу. Брачная связь сохраняется в таблице relationships как relationship_type = spouse (две симметричные записи); дети, у которых указаны оба родителя, показываются под общей карточкой пары. Для работы используется уже существующая таблица relationships.


Обновление семейного дерева: карточки двух супругов расположены в одной строке; вертикальная линия от середины между ними ведёт к ребёнку, поэтому ребёнок центрируется относительно обоих родителей. Существующие данные Supabase сохраняются.
