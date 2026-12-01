-- Workspace creation RPC, input constraints and a column-privilege fix.
-- Never edit the core migration; follow-ups live here.

-- ---------------------------------------------------------------------------
-- Input constraints
-- ---------------------------------------------------------------------------
alter table public.noesis_workspaces
  add constraint noesis_workspaces_slug_format
  check (slug ~ '^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$' and position('--' in slug) = 0);

alter table public.noesis_workspaces
  add constraint noesis_workspaces_name_length
  check (
    char_length(name) between 1 and 80
    and name !~ '^\s|\s$'          -- no leading/trailing whitespace (matches Zod .trim())
    and name !~ '[[:cntrl:]]'       -- no control characters / newlines
  );

-- ---------------------------------------------------------------------------
-- Atomic workspace creation (server-only; called with the service role)
-- Security invoker: the service role bypasses RLS, other roles cannot execute it.
-- MUST stay SECURITY INVOKER: p_owner is trusted only because just service_role can call this.
-- ---------------------------------------------------------------------------
create or replace function public.noesis_create_workspace(
  p_name  text,
  p_slug  text,
  p_owner uuid
)
returns public.noesis_workspaces
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ws    public.noesis_workspaces;
  v_count integer;
begin
  if p_owner is null then
    raise exception 'noesis_owner_required' using errcode = '22004';
  end if;

  -- Defence in depth: a user session may never create a workspace for someone else.
  if auth.uid() is not null and auth.uid() <> p_owner then
    raise exception 'noesis_owner_mismatch' using errcode = '42501';
  end if;

  -- Serialise concurrent creations by the same owner so the cap cannot be raced.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('noesis_create_workspace:' || p_owner::text, 0));

  select count(*) into v_count
  from public.noesis_workspace_members m
  where m.user_id = p_owner
    and m.role = 'owner';

  if v_count >= 10 then
    raise exception 'noesis_workspace_limit' using errcode = 'P0001';
  end if;

  insert into public.noesis_workspaces (name, slug, created_by)
  values (p_name, p_slug, p_owner)
  returning * into v_ws;

  insert into public.noesis_workspace_members (workspace_id, user_id, role)
  values (v_ws.id, p_owner, 'owner');

  return v_ws;
end;
$$;

revoke execute on function public.noesis_create_workspace(text, text, uuid) from public, anon, authenticated;
grant execute on function public.noesis_create_workspace(text, text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Security fix: workspace admins may update `name` only (not plan / created_by / slug).
-- ---------------------------------------------------------------------------
revoke update on public.noesis_workspaces from authenticated;
grant update (name) on public.noesis_workspaces to authenticated;
