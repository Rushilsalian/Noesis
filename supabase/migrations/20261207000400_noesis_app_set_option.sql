-- Ensure postgres can execute `set local role noesis_app` on PostgreSQL 16+ (including
-- environments where noesis_app pre-existed with set_option = false), and grant noesis_app
-- execute access on public.noesis_is_member while revoking execute from anon/authenticated.
grant noesis_app to postgres with set true;

revoke all on function public.noesis_is_member(uuid, public.noesis_member_role) from public, anon, authenticated;
grant execute on function public.noesis_is_member(uuid, public.noesis_member_role) to noesis_app, service_role;
