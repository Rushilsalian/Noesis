-- Phase 2 built-in demo datasource data (docs/specs/embed-core.md section 5, item 3).
-- Synthetic multi-tenant sales data: tenants acme, globex, initech. No real PII.
-- Server-only: no anon/authenticated access. The only other reader is the narrow login
-- role noesis_demo_reader (user decision Q1), used by the query engine for the demo datasource.
-- The role has NO password here and cannot log in until a human sets one. Do it once, outside
-- the repo: generate a SCRAM-SHA-256 verifier locally from 32+ random bytes (or use psql
-- `\password noesis_demo_reader`) and apply it with `alter role ... password 'SCRAM-SHA-256$...'`
-- in the SQL editor. Do not save that statement or the secret anywhere (no files, tickets or
-- chat). Put the Supavisor URL (user `noesis_demo_reader.<project-ref>`) in
-- NOESIS_DEMO_DATABASE_URL (Vercel env, Sensitive) only.

-- 1. Tables -------------------------------------------------------------------
create table public.noesis_demo_customers (
  tenant_id    text not null,
  customer_id  integer not null,
  name         text not null,
  segment      text not null,
  city         text not null,
  state        text not null,
  signup_date  date not null,
  primary key (tenant_id, customer_id)
);

create table public.noesis_demo_orders (
  tenant_id    text not null,
  order_id     bigint not null,
  customer_id  integer not null,
  order_date   date not null,
  category     text not null,
  channel      text not null,
  region       text not null,
  city         text not null,
  quantity     integer not null check (quantity > 0),
  amount_inr   numeric(14, 2) not null check (amount_inr >= 0),
  status       text not null,
  primary key (tenant_id, order_id),
  foreign key (tenant_id, customer_id)
    references public.noesis_demo_customers (tenant_id, customer_id)
);
create index noesis_demo_orders_tenant_date_idx
  on public.noesis_demo_orders (tenant_id, order_date);

alter table public.noesis_demo_customers enable row level security;
alter table public.noesis_demo_orders    enable row level security;

revoke all on public.noesis_demo_customers from anon, authenticated;
revoke all on public.noesis_demo_orders    from anon, authenticated;

-- 2. Read-only login role (no password in the repo) ---------------------------
do $$
begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'noesis_demo_reader') then
    create role noesis_demo_reader login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 3;
  end if;
end;
$$;

alter role noesis_demo_reader set default_transaction_read_only = on;
alter role noesis_demo_reader set statement_timeout = '10s';
alter role noesis_demo_reader set idle_in_transaction_session_timeout = '15s';

-- Fail closed: the role must have exactly the intended attributes and no memberships.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_roles r
    where r.rolname = 'noesis_demo_reader'
      and r.rolcanlogin
      and not r.rolsuper
      and not r.rolinherit
      and not r.rolcreaterole
      and not r.rolcreatedb
      and not r.rolreplication
      and not r.rolbypassrls
      and r.rolconnlimit = 3
  ) then
    raise exception 'noesis_demo_reader exists with unexpected attributes';
  end if;
  if exists (
    select 1 from pg_catalog.pg_auth_members m
    where m.member = 'noesis_demo_reader'::regrole
  ) then
    raise exception 'noesis_demo_reader must not be a member of any role';
  end if;
end;
$$;

grant usage on schema public to noesis_demo_reader;
grant select on public.noesis_demo_customers, public.noesis_demo_orders to noesis_demo_reader;

create policy noesis_demo_customers_reader_select on public.noesis_demo_customers
  for select to noesis_demo_reader using (true);
create policy noesis_demo_orders_reader_select on public.noesis_demo_orders
  for select to noesis_demo_reader using (true);

-- 3. Deterministic seed (setseed + generate_series) ---------------------------
select setseed(0.4242);

-- 500 customers per tenant
with
  cities(idx, city, state) as (values
    (1, 'Mumbai', 'Maharashtra'), (2, 'Pune', 'Maharashtra'),
    (3, 'Delhi', 'Delhi'), (4, 'Gurugram', 'Haryana'),
    (5, 'Bengaluru', 'Karnataka'), (6, 'Mysuru', 'Karnataka'),
    (7, 'Chennai', 'Tamil Nadu'), (8, 'Hyderabad', 'Telangana'),
    (9, 'Kolkata', 'West Bengal'), (10, 'Ahmedabad', 'Gujarat'),
    (11, 'Jaipur', 'Rajasthan'), (12, 'Kochi', 'Kerala')
  ),
  gen as materialized (
    select
      t.tenant_id,
      g as customer_id,
      1 + floor(random() * 12)::integer as city_idx,
      1 + floor(random() * 4)::integer  as seg_idx,
      30 + floor(random() * 1000)::integer as signup_days_ago
    from (values ('acme'), ('globex'), ('initech')) as t(tenant_id)
    cross join lateral generate_series(1, 500) as g
  )
insert into public.noesis_demo_customers
  (tenant_id, customer_id, name, segment, city, state, signup_date)
select
  gen.tenant_id,
  gen.customer_id,
  'Demo Customer ' || lpad(gen.customer_id::text, 4, '0'),
  (array['Enterprise', 'SMB', 'Consumer', 'Startup'])[gen.seg_idx],
  cities.city,
  cities.state,
  current_date - gen.signup_days_ago
from gen
join cities on cities.idx = gen.city_idx;

-- ~20,000 orders per tenant over the last 24 months (acme 20k, globex 18k, initech 22k)
with
  cat(idx, category, base_price) as (values
    (1, 'Electronics', 18000), (2, 'Apparel', 1800), (3, 'Home & Kitchen', 3500),
    (4, 'Grocery', 600), (5, 'Beauty', 1200), (6, 'Books', 450)
  ),
  chan(idx, channel) as (values
    (1, 'Web'), (2, 'Mobile App'), (3, 'Marketplace'), (4, 'Retail Store')
  ),
  region_of(city, region) as (values
    ('Mumbai', 'West'), ('Pune', 'West'), ('Ahmedabad', 'West'),
    ('Delhi', 'North'), ('Gurugram', 'North'), ('Jaipur', 'North'),
    ('Bengaluru', 'South'), ('Mysuru', 'South'), ('Chennai', 'South'),
    ('Hyderabad', 'South'), ('Kochi', 'South'),
    ('Kolkata', 'East')
  ),
  gen as materialized (
    select
      t.tenant_id,
      t.price_scale,
      g as order_id,
      1 + floor(random() * 500)::integer as customer_id,
      floor(730 * power(random(), 1.3))::integer as days_ago,
      1 + floor(random() * 6)::integer as cat_idx,
      1 + floor(random() * 4)::integer as chan_idx,
      1 + floor(power(random(), 2) * 9)::integer as qty,
      0.5 + random() as price_mult,
      random() as status_r
    from (values ('acme', 20000, 1.0), ('globex', 18000, 0.8), ('initech', 22000, 1.25))
      as t(tenant_id, n, price_scale)
    cross join lateral generate_series(1, t.n) as g
  )
insert into public.noesis_demo_orders
  (tenant_id, order_id, customer_id, order_date, category, channel, region, city,
   quantity, amount_inr, status)
select
  gen.tenant_id,
  gen.order_id,
  gen.customer_id,
  current_date - gen.days_ago,
  cat.category,
  chan.channel,
  region_of.region,
  c.city,
  gen.qty,
  round((gen.qty * cat.base_price * gen.price_mult * gen.price_scale)::numeric, 2),
  case
    when gen.status_r < 0.85 then 'completed'
    when gen.status_r < 0.90 then 'cancelled'
    when gen.status_r < 0.94 then 'returned'
    else 'pending'
  end
from gen
join cat  on cat.idx = gen.cat_idx
join chan on chan.idx = gen.chan_idx
join public.noesis_demo_customers c
  on c.tenant_id = gen.tenant_id and c.customer_id = gen.customer_id
join region_of on region_of.city = c.city;

analyze public.noesis_demo_customers;
analyze public.noesis_demo_orders;
