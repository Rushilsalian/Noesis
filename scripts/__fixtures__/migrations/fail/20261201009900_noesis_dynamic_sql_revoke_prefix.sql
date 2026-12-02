do $$ declare v text; begin if 'revoke on' <> '' then execute v; end if; end $$;
