-- Phase 5.1: Studio waitlist for early-access and exploring products.
-- Server-only access via service_role; RLS enabled with zero client policies.

create table if not exists public.noesis_waitlist (
  id           uuid primary key default gen_random_uuid(),
  product_slug text not null,
  email        text not null,
  name         text,
  company      text,
  role         text,
  source       text,
  consent      boolean not null,
  created_at   timestamptz not null default now(),
  constraint noesis_waitlist_product_email_key unique (product_slug, email),
  constraint noesis_waitlist_consent_check check (consent = true)
);

alter table public.noesis_waitlist enable row level security;

create index if not exists noesis_waitlist_product_created_idx
  on public.noesis_waitlist (product_slug, created_at desc);

revoke all on table public.noesis_waitlist from anon, authenticated;
grant all on table public.noesis_waitlist to service_role;

