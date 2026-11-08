-- Favorite media on the profile: up to 3 item sync_ids, comma-separated, in order.
-- Synced to profiles.favorite_item_ids (supabase/migrations/20261108000001_profile_favorites.sql).
ALTER TABLE `profile` ADD `favorite_item_ids` text;
