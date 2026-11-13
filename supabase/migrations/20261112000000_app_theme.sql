-- Color theme (palette) picked in Preferences → Appearance, synced like the
-- other settings columns. Values: classic, midnight, forest, sakura, ember, grape.
--
-- Apply before shipping the app version that syncs this column: sync selects
-- and upserts every local app_settings column.

alter table public.app_settings add column theme text not null default 'classic';
