alter table public.noesis_x rename to noesis_y;
alter function public.noesis_f() rename to noesis_g;
alter index public.noesis_i rename to noesis_j;
alter policy noesis_p on public.noesis_y rename to noesis_q;
alter table public.noesis_y rename column a to b;
alter table public.noesis_y rename constraint noesis_a to noesis_b;
alter table public.noesis_y add constraint noesis_c check (true);
alter table public.noesis_y set schema public;
