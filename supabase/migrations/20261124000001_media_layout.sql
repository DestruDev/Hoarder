-- Media page layout picked in Preferences → Appearance, synced like the other
-- settings columns. Values: side, backdrop, hero.
--
-- Superseded: the setting was removed before release, and
-- 20261124000002_followed_title_statuses.sql drops this column again. Kept so
-- the migration history matches what was applied remotely.

alter table public.app_settings add column media_layout text not null default 'backdrop';
