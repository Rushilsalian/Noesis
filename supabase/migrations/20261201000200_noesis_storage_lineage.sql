-- Private bucket for shared Lineage reports.
-- No storage.objects policies: all access goes through the service client and signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('noesis-lineage', 'noesis-lineage', false, 20971520, array['application/json'])
on conflict (id) do nothing;
