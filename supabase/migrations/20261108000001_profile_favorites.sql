-- Favorite media on profiles: up to 3 of the owner's items, in order.
--
-- Stored on the synced profiles row as comma-separated item sync_ids (synced like
-- every other profile column). Only ids are stored; viewers resolve them against
-- get_user_library, so a private account's favorites stay hidden from people who
-- can't see its library, and titles/covers are never copied out of items.
--
-- Apply before shipping the app version that syncs this column: sync selects
-- and upserts every local profile column.

alter table public.profiles add column favorite_item_ids text;

-- get_public_profile gains favorite_item_ids; result columns change, so drop and
-- recreate (same body as 20261108000000_profile_stats.sql plus the new column).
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
  favorite_item_ids text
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
    p.favorite_item_ids
  from (select 1) as one_row
  left join public.profiles p on p.user_id = target;
$$;

revoke execute on function public.get_public_profile(uuid) from public, anon;
grant execute on function public.get_public_profile(uuid) to authenticated;
