do $$ declare v text; begin execute format('revoke all on public.%I from %s', v, v); end $$;
