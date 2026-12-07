-- Hourly trigger for GET /api/cron/reports, moved off Vercel Cron (Hobby allows daily jobs only).
-- Supabase pg_cron runs every hour and pg_net calls the Vercel route with a dedicated REPORTS_CRON_SECRET bearer.
-- Shared Supabase project: every object we create is prefixed `noesis_`. The extensions are
-- project-wide and created idempotently (same precedent as postgis in noesis_core).
--
-- Secrets are NOT in this file. Store them in Supabase Vault once per project (SQL editor):
--   select vault.create_secret('<REPORTS_CRON_SECRET value>', 'noesis_reports_cron_secret');
--   select vault.create_secret('https://<noesis-web production host>.vercel.app', 'noesis_web_url');
-- REPORTS_CRON_SECRET is a dedicated value (also set as a Vercel env var on noesis-web); it is
-- deliberately NOT CRON_SECRET, which guards the other cron routes and billing approval tokens.
-- Until both exist, the job logs a notice and does nothing.
--
-- Check results (pg_net is async; cron.job_run_details only shows the request was queued):
--   select id, status_code, timed_out, error_msg, created from net._http_response order by created desc limit 5;
-- Rollback: select cron.unschedule('noesis_reports_hourly'); drop function public.noesis_trigger_reports_cron();
-- (leave the extensions: other apps on the shared project may use them).

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

create or replace function public.noesis_trigger_reports_cron()
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_secret text;
  v_base   text;
begin
  select decrypted_secret into v_secret
    from vault.decrypted_secrets where name = 'noesis_reports_cron_secret' limit 1;
  select decrypted_secret into v_base
    from vault.decrypted_secrets where name = 'noesis_web_url' limit 1;

  if v_secret is null or v_base is null then
    raise notice 'noesis_trigger_reports_cron: vault secrets missing, skipping';
    return null;
  end if;

  if v_base !~ '^https://[a-z0-9-]+\.vercel\.app/?$' then
    raise notice 'noesis_trigger_reports_cron: noesis_web_url is not an https *.vercel.app origin, skipping';
    return null;
  end if;

  return net.http_get(
    url                  := rtrim(v_base, '/') || '/api/cron/reports',
    headers              := jsonb_build_object('Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 60000
  );
end;
$$;

revoke all on function public.noesis_trigger_reports_cron() from public, anon, authenticated;

-- cron.schedule with a job name upserts, so re-running this migration is safe.
select cron.schedule(
  'noesis_reports_hourly',
  '0 * * * *',
  $cmd$select public.noesis_trigger_reports_cron()$cmd$
);
