-- create table users (a comment, must pass)
/* block /* nested */ drop table users; */
create extension if not exists postgis with schema extensions;
comment on table public.noesis_workspaces is 'create table users; drop table x';
create table public.noesis_things (id uuid primary key, "x" text);
create index noesis_things_x_idx on public.noesis_things (x);
alter table public.noesis_things enable row level security;
revoke all on public.noesis_things from anon;
create policy noesis_things_sel on public.noesis_things for select to authenticated using (id is not null);
create trigger noesis_things_upd before update on public.noesis_things
  for each row execute function public.noesis_set_updated_at();
create policy noesis_lineage_obj on storage.objects for select to authenticated
  using (bucket_id = 'noesis-lineage' and owner = auth.uid());
update storage.buckets set public = false where id = 'noesis-lineage';
delete from public.noesis_things where id is null;
comment on column public.noesis_things.x is 'x';
create or replace function public.noesis_note() returns void language plpgsql set search_path = '' as $$
begin
  -- drop table users;
  update public.noesis_things set x = 'it''s' where id is not null;
  execute 'insert into public.noesis_things (id) values (gen_random_uuid())';
end;
$$;
drop table if exists public.noesis_things;
