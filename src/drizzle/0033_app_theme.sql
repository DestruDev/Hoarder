-- Color theme (palette) chosen in Preferences → Appearance. Synced to
-- app_settings.theme (supabase/migrations/20261112000000_app_theme.sql).
ALTER TABLE `app_settings` ADD `theme` text DEFAULT 'classic' NOT NULL;
