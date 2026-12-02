-- Precondition guard: abort if any reports exist (NOT NULL / format checks assume an empty table).
do $$
begin
  if exists (select 1 from public.noesis_lineage_reports) then
    raise exception 'noesis_lineage_reports not empty';
  end if;
end
$$;

-- Lineage sharing (spec docs/specs/lineage.md section 6).
-- Precondition: public.noesis_lineage_reports has 0 rows (verified read-only on dev before authoring).
-- All writes to reports go through server route handlers (service role); clients may only read.

-- 1. Close the storage_path write gap ----------------------------------------
drop policy if exists noesis_lineage_owner_all on public.noesis_lineage_reports;

drop policy if exists noesis_lineage_reports_owner_select on public.noesis_lineage_reports;
create policy noesis_lineage_reports_owner_select on public.noesis_lineage_reports
  for select to authenticated using (owner_id = (select auth.uid()));

revoke insert, update, delete on public.noesis_lineage_reports from authenticated, anon;

-- 2. New columns --------------------------------------------------------------
alter table public.noesis_lineage_reports
  add column if not exists status         text        not null default 'pending',
  add column if not exists size_bytes     bigint,
  add column if not exists sha256         text,
  add column if not exists schema_version smallint    not null default 1,
  add column if not exists updated_at     timestamptz not null default now();

-- Constraints (drop-then-add so the migration can be re-run)
alter table public.noesis_lineage_reports
  drop constraint if exists noesis_lineage_reports_status_check,
  drop constraint if exists noesis_lineage_reports_size_bytes_check,
  drop constraint if exists noesis_lineage_reports_sha256_check,
  drop constraint if exists noesis_lineage_reports_share_slug_format,
  drop constraint if exists noesis_lineage_reports_storage_path_check,
  drop constraint if exists noesis_lineage_reports_ready_integrity;

alter table public.noesis_lineage_reports
  add constraint noesis_lineage_reports_status_check
    check (status in ('pending', 'ready')),
  add constraint noesis_lineage_reports_size_bytes_check
    check (size_bytes between 1 and 20971520),
  add constraint noesis_lineage_reports_sha256_check
    check (sha256 ~ '^[0-9a-f]{64}$'),
  add constraint noesis_lineage_reports_share_slug_format
    check (share_slug ~ '^[A-Za-z0-9]{22}$'),
  add constraint noesis_lineage_reports_storage_path_check
    check (storage_path = 'reports/' || owner_id::text || '/' || id::text || '.json'),
  add constraint noesis_lineage_reports_ready_integrity
    check (status <> 'ready' or (size_bytes is not null and sha256 is not null));

-- share_slug becomes mandatory (table is empty, so this cannot fail on data)
alter table public.noesis_lineage_reports alter column share_slug set not null;

drop trigger if exists noesis_lineage_reports_updated_at on public.noesis_lineage_reports;
create trigger noesis_lineage_reports_updated_at
  before update on public.noesis_lineage_reports
  for each row execute function public.noesis_set_updated_at();

create index if not exists noesis_lineage_reports_owner_idx
  on public.noesis_lineage_reports (owner_id, created_at desc);

-- 3. Anon: column-level read of public, ready rows only --------------------------
revoke all on public.noesis_lineage_reports from anon;
grant select (id, title, visibility, share_slug, object_count, schema_version, created_at)
  on public.noesis_lineage_reports to anon;

-- SECURITY: never add a SELECT policy for `authenticated` on non-owned rows without first
-- narrowing authenticated's column grant (it holds table-wide SELECT incl. owner_id/storage_path).
drop policy if exists noesis_lineage_public_select on public.noesis_lineage_reports;
create policy noesis_lineage_public_select on public.noesis_lineage_reports
  for select to anon
  using (visibility = 'public' and status = 'ready');

-- 4. Server-only tables (RLS on, no policies, no client grants) ------------------
create table if not exists public.noesis_cli_tokens (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  name          text not null,
  token_prefix  text not null,
  token_hash    text not null unique,
  scopes        text[] not null default '{}'
                  check (scopes <@ array['lineage:share']::text[]),
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  expires_at    timestamptz not null,
  revoked_at    timestamptz
);
create index if not exists noesis_cli_tokens_user_idx
  on public.noesis_cli_tokens (user_id, created_at desc);

create table if not exists public.noesis_cli_device_codes (
  id                uuid primary key default gen_random_uuid(),
  device_code_hash  text not null unique,
  user_code         text not null,
  user_id           uuid references auth.users (id) on delete cascade,
  status            text not null default 'pending'
                      check (status in ('pending', 'approved', 'consumed', 'expired')),
  created_at        timestamptz not null default now(),
  expires_at        timestamptz not null,
  approved_at       timestamptz
);

create unique index if not exists noesis_cli_device_codes_pending_user_code_idx
  on public.noesis_cli_device_codes (user_code) where status = 'pending';

alter table public.noesis_cli_tokens       enable row level security;
alter table public.noesis_cli_device_codes enable row level security;

revoke all on public.noesis_cli_tokens       from anon, authenticated;
revoke all on public.noesis_cli_device_codes from anon, authenticated;

-- Re-assert the 0300 hardening on the reports table (revoke all above covers anon;
-- authenticated keeps SELECT only).
revoke truncate, references, trigger, maintain on public.noesis_lineage_reports from authenticated;
