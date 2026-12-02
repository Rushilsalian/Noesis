-- The one allowed cluster-level role (user decision Q1): exact statements only.
create table public.noesis_demo_t (id int primary key);
alter table public.noesis_demo_t enable row level security;
revoke all on public.noesis_demo_t from anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'noesis_demo_reader') then
    create role noesis_demo_reader login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 3;
  end if;
end;
$$;

ALTER ROLE   noesis_demo_reader
  SET default_transaction_read_only = on;
alter role noesis_demo_reader set statement_timeout = '10s';
alter role noesis_demo_reader set idle_in_transaction_session_timeout = '15s';
grant usage on schema public to noesis_demo_reader;
grant select on public.noesis_demo_t to noesis_demo_reader;
create policy noesis_demo_t_reader_select on public.noesis_demo_t
  for select to noesis_demo_reader using (true);
