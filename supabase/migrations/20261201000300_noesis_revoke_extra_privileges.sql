-- Hardening (security review Low-4): Supabase default privileges give `authenticated`
-- TRUNCATE (bypasses RLS), REFERENCES, TRIGGER and MAINTAIN on every public table.
-- Noesis tables never need these for client roles. Applies to every noesis_ table
-- that exists at this point; later migrations must revoke per new table.
do $$
declare
  t record;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and tablename like 'noesis\_%'
  loop
    execute format(
      'revoke truncate, references, trigger, maintain on public.%I from authenticated, anon',
      t.tablename
    );
  end loop;
end;
$$;
