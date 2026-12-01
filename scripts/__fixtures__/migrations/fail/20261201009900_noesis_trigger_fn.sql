create trigger noesis_t before update on public.noesis_x for each row execute function public.set_updated_at();
