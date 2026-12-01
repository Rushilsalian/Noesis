create table public.noesis_dyn (id int);
alter table public.noesis_dyn enable row level security;
do $$
declare t record;
begin
  for t in select tablename from pg_tables where tablename like 'noesis\_%' loop
    execute format('revoke all on public.%I from anon', t.tablename);
  end loop;
end;
$$;
