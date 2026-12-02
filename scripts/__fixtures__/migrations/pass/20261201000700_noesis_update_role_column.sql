-- A column named role is not a session role switch; literal / format() execute is fine.
update public.noesis_workspace_members set role = 'owner' where false;
update public.noesis_workspace_members m set role = 'viewer' where false;
insert into public.noesis_workspace_members (workspace_id, user_id, role)
  select workspace_id, user_id, role from public.noesis_workspace_members where false
  on conflict (workspace_id, user_id) do update set role = excluded.role;

do $$
declare
  t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename like 'noesis\_%' loop
    execute format('revoke all on public.%I from anon', t.tablename);
  end loop;
  execute 'select 1';
end;
$$;
