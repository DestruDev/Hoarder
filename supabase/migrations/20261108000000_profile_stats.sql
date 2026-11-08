-- Profile pages show when an account joined and the owner's library stats.
--
-- Joined: auth.users is not readable by clients, so a small SECURITY DEFINER
-- helper exposes only the month the account was created, never the exact time.
--
-- Library: items RLS stays own-rows-only (sync pulls rely on that). Other
-- people's rows are served by get_user_library, which applies the same
-- visibility rule as activity: yourself, people you follow, or public accounts.
-- Notes are left out; they're personal.

create function public.joined_month(target uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select date_trunc('month', u.created_at)::date from auth.users u where u.id = target;
$$;

revoke execute on function public.joined_month(uuid) from public, anon;
grant execute on function public.joined_month(uuid) to authenticated;

-- Result columns change again, so drop and recreate.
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
  joined_month date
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
    public.joined_month(target)
  from (select 1) as one_row
  left join public.profiles p on p.user_id = target;
$$;

revoke execute on function public.get_public_profile(uuid) from public, anon;
grant execute on function public.get_public_profile(uuid) to authenticated;

create function public.get_user_library(target uuid)
returns table (
  sync_id uuid,
  title text,
  media_type text,
  status text,
  rating real,
  cover_image_url text,
  release_status text,
  manga_origin text,
  total_episodes integer,
  total_pages integer,
  total_chapters integer,
  current_episodes integer,
  current_pages integer,
  current_chapters integer,
  date_added text,
  start_date text,
  finish_date text,
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.sync_id, i.title, i.media_type, i.status, i.rating, i.cover_image_url,
    i.release_status, i.manga_origin, i.total_episodes, i.total_pages,
    i.total_chapters, i.current_episodes, i.current_pages, i.current_chapters,
    i.date_added, i.start_date, i.finish_date, i.updated_at
  from public.items i
  where i.user_id = target
    and i.deleted_at is null
    and (select auth.uid()) is not null
    and (
      target = (select auth.uid())
      or exists (
        select 1 from public.follows f
        where f.follower_id = (select auth.uid()) and f.followee_id = target
      )
      or exists (
        select 1 from public.social_settings s
        where s.user_id = target and not s.is_private
      )
    )
  order by i.date_added desc;
$$;

revoke execute on function public.get_user_library(uuid) from public, anon;
grant execute on function public.get_user_library(uuid) to authenticated;
