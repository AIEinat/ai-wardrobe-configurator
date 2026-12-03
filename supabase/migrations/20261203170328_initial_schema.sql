-- Initial schema for the wardrobe configurator. Model and decisions: docs/data-model.html.
-- Access model: only the FastAPI backend (service_role) talks to these tables. RLS is on everywhere
-- with no policies, and anon/authenticated get no grants, so the Data API exposes nothing publicly.

create extension if not exists pg_cron;

-- ---------------------------------------------------------------- enums
create type public.design_state as enum ('draft', 'submitted');
create type public.design_origin as enum ('customer', 'staff');
create type public.author_kind as enum ('customer', 'staff', 'ai_approved');
create type public.request_status as enum ('new', 'under_review', 'quoted', 'closed');
create type public.artifact_kind as enum ('pdf', 'image', 'bom');
create type public.quotation_status as enum ('draft', 'sent', 'accepted', 'declined', 'expired');

-- ---------------------------------------------------------------- helpers
create function public.set_updated_at() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function public.reject_change() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  raise exception '% rows are immutable', tg_table_name;
end;
$$;

-- ---------------------------------------------------------------- staff
create table public.staff_profiles (
  id uuid primary key references auth.users (id),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- designs
-- A draft holds its mutable state here; from submission on, content lives only in design_versions.
create table public.designs (
  id uuid primary key default gen_random_uuid(),
  state public.design_state not null default 'draft',
  origin public.design_origin not null,
  draft jsonb check (draft is null or jsonb_typeof(draft) = 'object'),
  draft_revision integer not null default 1 check (draft_revision >= 1),
  session_token_hash text unique,
  expires_at timestamptz,
  current_version_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint designs_state_shape check (
    (state = 'draft' and draft is not null and current_version_id is null)
    or (state = 'submitted' and draft is null and session_token_hash is null
        and expires_at is null and current_version_id is not null)
  ),
  -- A customer draft is reachable only through its anonymous session token and always expires.
  constraint designs_customer_draft_token check (
    not (state = 'draft' and origin = 'customer')
    or (session_token_hash is not null and expires_at is not null)
  )
);

create table public.design_versions (
  id uuid primary key default gen_random_uuid(),
  design_id uuid not null references public.designs (id),
  revision integer not null check (revision >= 1),
  parent_version_id uuid references public.design_versions (id),
  design jsonb not null check (jsonb_typeof(design) = 'object'),
  schema_version integer not null check (schema_version >= 1),
  catalog_version text not null check (char_length(catalog_version) between 1 and 64),
  author_kind public.author_kind not null,
  created_by uuid references public.staff_profiles (id),
  created_at timestamptz not null default now(),
  -- Two saves on the same base revision collide here; the backend turns that into a 409.
  unique (design_id, revision),
  unique (design_id, id),
  check (author_kind <> 'staff' or created_by is not null)
);

-- The current version must belong to the same design.
alter table public.designs
  add constraint designs_current_version_fk
  foreign key (id, current_version_id) references public.design_versions (design_id, id);

-- ---------------------------------------------------------------- quotation requests
create sequence public.quotation_request_number_seq;

create table public.quotation_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default (
    'QR-' || to_char(now() at time zone 'Asia/Jerusalem', 'YYYY') || '-'
    || lpad(nextval('public.quotation_request_number_seq')::text, 5, '0')
  ),
  design_id uuid not null,
  submitted_version_id uuid not null,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 120),
  phone text not null check (phone ~ '^\+?[0-9]{7,15}$'),
  email text not null check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  customer_notes text check (char_length(customer_notes) <= 2000),
  status public.request_status not null default 'new',
  idempotency_key text not null unique check (char_length(idempotency_key) between 16 and 128),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The submitted version must belong to the request's design.
  foreign key (design_id, submitted_version_id) references public.design_versions (design_id, id),
  unique (id, design_id)
);

-- Who moved a request between statuses, and when (decision Q3).
create table public.request_events (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.quotation_requests (id),
  staff_id uuid references public.staff_profiles (id),
  from_status public.request_status,
  to_status public.request_status not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- derived per version
create table public.validation_results (
  id uuid primary key default gen_random_uuid(),
  design_version_id uuid not null references public.design_versions (id),
  rule_version text not null check (char_length(rule_version) between 1 and 64),
  passed boolean not null,
  issues jsonb not null default '[]' check (jsonb_typeof(issues) = 'array'),
  created_at timestamptz not null default now()
);

create table public.design_artifacts (
  id uuid primary key default gen_random_uuid(),
  design_version_id uuid not null references public.design_versions (id),
  kind public.artifact_kind not null,
  storage_path text not null unique check (char_length(storage_path) between 1 and 512),
  content_type text not null,
  size_bytes integer not null check (size_bytes >= 0),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- staff work
create table public.staff_notes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.quotation_requests (id),
  staff_id uuid not null references public.staff_profiles (id),
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now()
);

create table public.quotations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  design_id uuid not null,
  design_version_id uuid not null,
  amount numeric(12, 2) not null check (amount >= 0),
  currency char(3) not null default 'ILS' check (currency ~ '^[A-Z]{3}$'),
  includes_vat boolean not null default true,
  valid_until date,
  terms text check (char_length(terms) <= 5000),
  status public.quotation_status not null default 'draft',
  sent_at timestamptz,
  delivery_channel text check (delivery_channel in ('manual', 'email', 'whatsapp')),
  delivery_ref text check (char_length(delivery_ref) <= 256),
  created_by uuid not null references public.staff_profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The priced version must belong to the same design as the request.
  foreign key (request_id, design_id) references public.quotation_requests (id, design_id),
  foreign key (design_id, design_version_id) references public.design_versions (design_id, id),
  -- Anything past draft has been sent; a quotation is never marked sent without a send time.
  check (status = 'draft' or (sent_at is not null and delivery_channel is not null))
);

-- ---------------------------------------------------------------- triggers
create trigger designs_updated_at before update on public.designs
  for each row execute function public.set_updated_at();
create trigger quotation_requests_updated_at before update on public.quotation_requests
  for each row execute function public.set_updated_at();
create trigger quotations_updated_at before update on public.quotations
  for each row execute function public.set_updated_at();
create trigger design_versions_immutable before update or delete on public.design_versions
  for each row execute function public.reject_change();

-- ---------------------------------------------------------------- indexes (FKs and dashboard)
create index designs_draft_expiry_idx on public.designs (expires_at) where state = 'draft';
create index design_versions_parent_idx on public.design_versions (parent_version_id);
create index design_versions_created_by_idx on public.design_versions (created_by);
create index quotation_requests_version_idx on public.quotation_requests (design_id, submitted_version_id);
create index quotation_requests_status_idx on public.quotation_requests (status, submitted_at desc);
create index request_events_request_idx on public.request_events (request_id);
create index request_events_staff_idx on public.request_events (staff_id);
create index validation_results_version_idx on public.validation_results (design_version_id);
create index design_artifacts_version_idx on public.design_artifacts (design_version_id);
create index staff_notes_request_idx on public.staff_notes (request_id);
create index staff_notes_staff_idx on public.staff_notes (staff_id);
create index quotations_request_idx on public.quotations (request_id, design_id);
create index quotations_version_idx on public.quotations (design_id, design_version_id);
create index quotations_created_by_idx on public.quotations (created_by);

-- ---------------------------------------------------------------- access
alter table public.staff_profiles enable row level security;
alter table public.designs enable row level security;
alter table public.design_versions enable row level security;
alter table public.quotation_requests enable row level security;
alter table public.request_events enable row level security;
alter table public.validation_results enable row level security;
alter table public.design_artifacts enable row level security;
alter table public.staff_notes enable row level security;
alter table public.quotations enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on function public.set_updated_at(), public.reject_change() from public, anon, authenticated;

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------------------------------------------------------------- storage
-- Private bucket for PDFs, images and BOMs; staff download through short-lived signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('artifacts', 'artifacts', false, 20971520,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/json', 'text/csv'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------- jobs
-- Unsubmitted customer drafts expire 30 days after their last save (decision Q1).
select cron.schedule(
  'delete-expired-drafts',
  '17 3 * * *',
  $$delete from public.designs where state = 'draft' and expires_at < now()$$
);
