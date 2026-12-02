-- Phase 3 (Embed SDK): API key hardening, allowed origins, embed authorize function.
-- Spec: docs/specs/embed-sdk.md section 4. Precondition (verified read-only on dev before
-- writing this file): noesis_api_keys has 0 rows, so the new checks and unique constraints
-- cannot fail on existing data. Server-only tables: RLS on, no policies, client roles revoked.

-- 1. noesis_api_keys ---------------------------------------------------------
alter table public.noesis_api_keys
  add column if not exists scopes     text[] not null default '{embed:mint}',
  add column if not exists revoked_by uuid references auth.users (id) on delete set null;

-- Constraints are dropped first so the migration can be re-run safely.
alter table public.noesis_api_keys
  drop constraint if exists noesis_api_keys_scopes_check,
  drop constraint if exists noesis_api_keys_key_prefix_check,
  drop constraint if exists noesis_api_keys_key_hash_check,
  drop constraint if exists noesis_api_keys_key_hash_key,
  drop constraint if exists noesis_api_keys_id_workspace_key,
  add constraint noesis_api_keys_scopes_check
    -- Exactly one scope, one-dimensional (so no duplicates). Widen this check together
    -- with any new scope.
    check (pg_catalog.array_ndims(scopes) = 1 and pg_catalog.cardinality(scopes) = 1
           and scopes <@ array['embed:mint']::text[]),
  add constraint noesis_api_keys_key_prefix_check
    check (key_prefix ~ '^nk_[A-Za-z0-9]{8}$'),
  add constraint noesis_api_keys_key_hash_check
    check (key_hash ~ '^[0-9a-f]{64}$'),
  add constraint noesis_api_keys_key_hash_key
    unique (key_hash),
  add constraint noesis_api_keys_id_workspace_key
    unique (id, workspace_id);

create index if not exists noesis_api_keys_workspace_idx
  on public.noesis_api_keys (workspace_id, created_at desc);

-- At most 20 active (not revoked) keys per workspace. The advisory lock serialises
-- concurrent inserts for the same workspace so the count cannot be raced past the cap.
create or replace function public.noesis_api_keys_active_cap()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_active integer;
begin
  if new.revoked_at is not null then
    return new;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('noesis_api_keys:' || new.workspace_id::text, 0)
  );
  select pg_catalog.count(*) into v_active
  from public.noesis_api_keys k
  where k.workspace_id = new.workspace_id
    and k.revoked_at is null
    and k.id <> new.id;
  if v_active >= 20 then
    raise exception 'noesis_api_keys_active_cap: workspace already has 20 active API keys'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.noesis_api_keys_active_cap() from public, anon, authenticated;

drop trigger if exists noesis_api_keys_active_cap on public.noesis_api_keys;
create trigger noesis_api_keys_active_cap
  before insert or update of revoked_at on public.noesis_api_keys
  for each row execute function public.noesis_api_keys_active_cap();

-- 2. noesis_embed_origins ----------------------------------------------------
create table if not exists public.noesis_embed_origins (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null references public.noesis_workspaces (id) on delete cascade,
  origin        text not null,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint noesis_embed_origins_origin_check
    check (origin ~ '^(https://[a-z0-9.-]+(:[0-9]{1,5})?|http://(localhost|127\.0\.0\.1)(:[0-9]{1,5})?)$'),
  constraint noesis_embed_origins_workspace_origin_key
    unique (workspace_id, origin)
);
alter table public.noesis_embed_origins enable row level security;

create or replace function public.noesis_embed_origins_cap()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('noesis_embed_origins:' || new.workspace_id::text, 0)
  );
  select pg_catalog.count(*) into v_count
  from public.noesis_embed_origins o
  where o.workspace_id = new.workspace_id;
  if v_count >= 20 then
    raise exception 'noesis_embed_origins_cap: workspace already has 20 allowed origins'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.noesis_embed_origins_cap() from public, anon, authenticated;

drop trigger if exists noesis_embed_origins_cap on public.noesis_embed_origins;
create trigger noesis_embed_origins_cap
  before insert on public.noesis_embed_origins
  for each row execute function public.noesis_embed_origins_cap();

-- workspace_id is immutable on both tables, so the caps cannot be bypassed by moving rows.
create or replace function public.noesis_embed_workspace_immutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'noesis: workspace_id is immutable' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke execute on function public.noesis_embed_workspace_immutable() from public, anon, authenticated;

drop trigger if exists noesis_api_keys_workspace_immutable on public.noesis_api_keys;
create trigger noesis_api_keys_workspace_immutable
  before update of workspace_id on public.noesis_api_keys
  for each row execute function public.noesis_embed_workspace_immutable();

drop trigger if exists noesis_embed_origins_workspace_immutable on public.noesis_embed_origins;
create trigger noesis_embed_origins_workspace_immutable
  before update of workspace_id on public.noesis_embed_origins
  for each row execute function public.noesis_embed_workspace_immutable();

-- 3. Authorize function (called by embed routes after JWT verification) ---------
-- Always returns exactly one row. Precedence: key_revoked, not_found, origin_not_allowed, ok.
-- Table columns are always qualified with aliases to avoid clashes with the OUT parameters.
create or replace function public.noesis_embed_authorize(
  p_workspace_id uuid,
  p_dashboard_id uuid,
  p_api_key_id   uuid,
  p_origin       text
)
returns table (status text, published_spec jsonb, published_version integer)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_spec    jsonb;
  v_version integer;
begin
  if not exists (
    select 1 from public.noesis_api_keys k
    where k.id = p_api_key_id
      and k.workspace_id = p_workspace_id
      and k.revoked_at is null
      and 'embed:mint' = any (k.scopes)
  ) then
    return query select 'key_revoked'::text, null::jsonb, null::integer;
    return;
  end if;

  select d.published_spec, d.published_version into v_spec, v_version
  from public.noesis_dashboards d
  where d.id = p_dashboard_id
    and d.workspace_id = p_workspace_id
    and d.status = 'published'
    and d.published_spec is not null;
  if not found then
    return query select 'not_found'::text, null::jsonb, null::integer;
    return;
  end if;

  if p_origin is null or not exists (
    select 1 from public.noesis_embed_origins o
    where o.workspace_id = p_workspace_id
      and o.origin = p_origin
  ) then
    return query select 'origin_not_allowed'::text, null::jsonb, null::integer;
    return;
  end if;

  return query select 'ok'::text, v_spec, v_version;
end;
$$;

revoke execute on function public.noesis_embed_authorize(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.noesis_embed_authorize(uuid, uuid, uuid, text) to service_role;

-- 4. Privileges ----------------------------------------------------------------
-- RLS stays on with no policies (server-only). Revoke everything from client roles,
-- which includes truncate, references, trigger and maintain.
revoke all on public.noesis_api_keys from anon, authenticated;
revoke all on public.noesis_embed_origins from anon, authenticated;
