create trigger noesis_t after insert on auth.users for each row execute function public.noesis_set_updated_at();
