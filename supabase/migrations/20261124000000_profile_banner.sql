-- Profile banners: a wide photo you pick, shown across the top of your profile.
--
-- Stored like avatars: one file per account at <uid>/banner.jpg in the public
-- `avatars` bucket (the folder policies in 20261108000002_avatars.sql already
-- cover it), overwritten on change, with its public URL on the synced profiles
-- row. The app resizes to 1500x500 JPEG before upload, under the bucket's 1 MB limit.
--
-- Apply before shipping the app version that syncs this column: sync selects
-- and upserts every local profile column.

alter table public.profiles add column banner_url text;

-- get_public_profile gains banner_url; result columns change, so drop and
-- recreate (same body as 20261108000001_profile_favorites.sql plus the new column).
drop function public.get_public_profile(uuid);

create function public.get_public_profile(target uuid)
returns table (
  user_id uuid,
  username text,
  display_name text,
  description text,
  avatar_url text,
  follower_count bigint,
  following_count bigint,
  is_following boolean,
  is_private boolean,
  joined_month date,
  favorite_item_ids text,
  banner_url text
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    target,
    (select u.username from public.usernames u where u.user_id = target),
    p.name,
    p.description,
    p.avatar_url,
    (select count(*) from public.follows f where f.followee_id = target),
    (select count(*) from public.follows f where f.follower_id = target),
    exists (
      select 1 from public.follows f
      where f.follower_id = (select auth.uid()) and f.followee_id = target
    ),
    coalesce((select s.is_private from public.social_settings s where s.user_id = target), true),
    public.joined_month(target),
    p.favorite_item_ids,
    p.banner_url
  from (select 1) as one_row
  left join public.profiles p on p.user_id = target;
$$;

revoke execute on function public.get_public_profile(uuid) from public, anon;
grant execute on function public.get_public_profile(uuid) to authenticated;
