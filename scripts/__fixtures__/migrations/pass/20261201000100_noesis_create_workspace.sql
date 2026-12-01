alter table public.noesis_workspaces
  add constraint noesis_workspaces_slug_format
  check (slug ~ '^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$' and position('--' in slug) = 0);
alter table public.noesis_workspaces
  add constraint noesis_workspaces_name_length check (char_length(name) between 1 and 80);

create or replace function public.noesis_create_workspace(p_name text, p_slug text, p_owner uuid)
returns public.noesis_workspaces
language plpgsql
security invoker
set search_path = ''
as $$
declare
  ws public.noesis_workspaces;
begin
  if (select count(*) from public.noesis_workspaces w where w.created_by = p_owner) >= 10 then
    raise exception 'noesis_workspace_limit' using errcode = 'P0001';
  end if;
  insert into public.noesis_workspaces (name, slug, created_by)
    values (p_name, p_slug, p_owner) returning * into ws;
  insert into public.noesis_workspace_members (workspace_id, user_id, role)
    values (ws.id, p_owner, 'owner');
  return ws;
end;
$$;

revoke execute on function public.noesis_create_workspace(text, text, uuid) from public, anon, authenticated;
grant execute on function public.noesis_create_workspace(text, text, uuid) to service_role;

revoke update on public.noesis_workspaces from authenticated;
grant update (name) on public.noesis_workspaces to authenticated;
