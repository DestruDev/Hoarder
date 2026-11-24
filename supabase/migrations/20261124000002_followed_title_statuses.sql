-- "People you follow" on a title's page: where each account you follow has
-- that title in their library (status, score, progress).
--
-- Items are readable only by their owner (RLS), so this is security definer.
-- It only ever returns rows of accounts the caller follows, which
-- get_user_library already lets the caller see (private accounts included,
-- since following needs no approval). Notes and dates are left out.
-- Titles match the way the app matches them locally: same media type, title
-- compared trimmed and case-insensitively.

create function public.get_followed_title_statuses(target_title text, target_media_type text)
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  status text,
  rating real,
  current_episodes integer,
  current_pages integer,
  current_chapters integer,
  total_episodes integer,
  total_pages integer,
  total_chapters integer,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.user_id,
    (select u.username from public.usernames u where u.user_id = i.user_id),
    p.name,
    p.avatar_url,
    i.status,
    i.rating,
    i.current_episodes,
    i.current_pages,
    i.current_chapters,
    i.total_episodes,
    i.total_pages,
    i.total_chapters,
    i.updated_at
  from public.follows f
  join public.items i on i.user_id = f.followee_id
  left join public.profiles p on p.user_id = i.user_id
  where f.follower_id = (select auth.uid())
    and i.deleted_at is null
    and i.media_type = target_media_type
    and lower(trim(i.title)) = lower(trim(target_title))
  order by i.updated_at desc nulls last
  limit 100;
$$;

revoke execute on function public.get_followed_title_statuses(text, text) from public, anon;
grant execute on function public.get_followed_title_statuses(text, text) to authenticated;

-- The media page layout setting (20261124000001_media_layout.sql) was removed
-- before release; no app version syncs this column.
alter table public.app_settings drop column media_layout;
