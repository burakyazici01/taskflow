-- TaskFlow schema. Run this once in the Supabase SQL editor.

create table if not exists public.columns (
  id       uuid primary key default gen_random_uuid(),
  title    text not null,
  position integer not null default 0
);

create table if not exists public.cards (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text,
  column_id   uuid not null references public.columns(id) on delete cascade,
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists cards_column_position_idx on public.cards (column_id, position);

-- Default board columns (only inserted when the table is empty).
insert into public.columns (title, position)
select t.title, t.position
from (values ('Yapılacak', 0), ('Devam Ediyor', 1), ('Tamamlandı', 2)) as t(title, position)
where not exists (select 1 from public.columns);

-- Row Level Security. The app has no login, so the public (anon) key is allowed
-- to read and write. Anyone who has your site URL and anon key can edit the
-- board. Add Supabase Auth and per-user policies before storing private data.
alter table public.columns enable row level security;
alter table public.cards   enable row level security;

drop policy if exists "anon read columns"  on public.columns;
drop policy if exists "anon all cards"     on public.cards;

create policy "anon read columns" on public.columns for select to anon using (true);
create policy "anon all cards"    on public.cards   for all    to anon using (true) with check (true);
