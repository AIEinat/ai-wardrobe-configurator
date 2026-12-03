-- Photos a customer attaches to a design (an existing wardrobe or an inspiration picture).
-- Files live in the private Storage bucket "design-photos"; this table records which belong to
-- which design. Only the backend (service_role) reads or writes either.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('design-photos', 'design-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create table public.design_photos (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.designs (id) on delete cascade,
  storage_path text not null unique check (char_length(storage_path) between 1 and 512),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now()
);

create index design_photos_design_idx on public.design_photos (design_id);

alter table public.design_photos enable row level security;
revoke all on public.design_photos from anon, authenticated;
grant select, insert, update, delete on public.design_photos to service_role;
