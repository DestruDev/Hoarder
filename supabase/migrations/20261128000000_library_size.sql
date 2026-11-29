-- Library entry size: how big rows (list view) and posters (card view) are in
-- your Library, chosen in Preferences → Library. One of large, medium, small.
--
-- Apply before shipping the app version that syncs this column: sync selects
-- and upserts every local app_settings column.

alter table public.app_settings add column library_size text not null default 'large';
