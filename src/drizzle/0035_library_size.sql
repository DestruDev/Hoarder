-- Library entry size (Large, Medium, Small) chosen in Preferences → Library.
-- Synced to app_settings.library_size
-- (supabase/migrations/20261128000000_library_size.sql).
ALTER TABLE `app_settings` ADD `library_size` text DEFAULT 'large' NOT NULL;
