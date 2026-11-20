-- Progress activity: raising episodes, chapters or pages on an in-progress or
-- revisiting title posts "watched episodes 3-4" style entries.
--
-- The app may sync each +1 as its own update, so a raise that continues a
-- progress entry from the last 15 minutes extends that entry (episode 1 -> 1-4)
-- instead of adding another. It's updated in place, so likes stay.

alter table public.activities
  drop constraint activities_kind_check,
  add constraint activities_kind_check check (kind in ('added', 'status', 'progress')),
  -- 'progress': units progress_from..progress_to (both inclusive) were finished.
  add column progress_from integer,
  add column progress_to integer;

create or replace function public.items_record_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_kind text;
  recent boolean := new.updated_at > now() - interval '7 days';
  old_progress integer;
  new_progress integer;
  last_activity public.activities%rowtype;
begin
  -- Item removed: its activity (and, by cascade, likes) goes with it.
  if tg_op = 'UPDATE' and new.deleted_at is not null and old.deleted_at is null then
    delete from public.activities where item_sync_id = new.sync_id;
    return null;
  end if;

  if new.deleted_at is not null or not recent then
    return null;
  end if;

  if tg_op = 'INSERT' then
    event_kind := 'added';
  elsif new.status is distinct from old.status
    and new.status in ('completed', 'dropped', 'planning') then
    event_kind := 'status';
  elsif new.status in ('in_progress', 'revisiting') then
    -- Episodes for shows, chapters for Asian comics, pages for books and
    -- American comics. Movies and games have no progress.
    if new.media_type in ('tv', 'anime') then
      old_progress := coalesce(old.current_episodes, 0);
      new_progress := new.current_episodes;
    elsif new.media_type = 'comic' and coalesce(new.manga_origin, 'american') <> 'american' then
      old_progress := coalesce(old.current_chapters, 0);
      new_progress := new.current_chapters;
    elsif new.media_type in ('book', 'comic') then
      old_progress := coalesce(old.current_pages, 0);
      new_progress := new.current_pages;
    end if;

    if new_progress is null or new_progress <= old_progress then
      return null;
    end if;

    select * into last_activity
    from public.activities
    where item_sync_id = new.sync_id
    order by created_at desc, id desc
    limit 1;

    if last_activity.kind = 'progress'
      and last_activity.progress_to = old_progress
      and last_activity.created_at > now() - interval '15 minutes' then
      update public.activities
      set progress_to = new_progress,
          status = new.status,
          title = new.title,
          cover_image_url = new.cover_image_url,
          created_at = least(new.updated_at, now())
      where id = last_activity.id;
      return null;
    end if;

    insert into public.activities
      (user_id, item_sync_id, kind, status, title, media_type, manga_origin, cover_image_url,
       progress_from, progress_to, created_at)
    values
      (new.user_id, new.sync_id, 'progress', new.status, new.title, new.media_type,
       new.manga_origin, new.cover_image_url, old_progress + 1, new_progress,
       least(new.updated_at, now()));
    return null;
  else
    return null;
  end if;

  insert into public.activities
    (user_id, item_sync_id, kind, status, title, media_type, manga_origin, cover_image_url, created_at)
  values
    (new.user_id, new.sync_id, event_kind, new.status, new.title, new.media_type,
     new.manga_origin, new.cover_image_url, least(new.updated_at, now()));

  return null;
end;
$$;

revoke execute on function public.items_record_activity() from public, anon, authenticated;

-- get_feed returns the progress range. Its result columns change, so it has to
-- be dropped and recreated rather than replaced.
drop function public.get_feed(uuid, boolean, timestamptz, bigint, integer);

create function public.get_feed(
  author uuid default null,
  following_only boolean default false,
  before_created_at timestamptz default null,
  before_id bigint default null,
  page_size integer default 30
)
returns table (
  id bigint,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  kind text,
  status text,
  title text,
  media_type text,
  manga_origin text,
  cover_image_url text,
  progress_from integer,
  progress_to integer,
  created_at timestamptz,
  like_count bigint,
  liked boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    a.id,
    a.user_id,
    u.username,
    p.name,
    p.avatar_url,
    a.kind,
    a.status,
    a.title,
    a.media_type,
    a.manga_origin,
    a.cover_image_url,
    a.progress_from,
    a.progress_to,
    a.created_at,
    (select count(*) from public.activity_likes l where l.activity_id = a.id),
    exists (
      select 1 from public.activity_likes l
      where l.activity_id = a.id and l.user_id = (select auth.uid())
    )
  from public.activities a
  left join public.usernames u on u.user_id = a.user_id
  left join public.profiles p on p.user_id = a.user_id
  where (author is null or a.user_id = author)
    and (
      author is not null
      or a.user_id = (select auth.uid())
      or exists (
        select 1 from public.follows f
        where f.follower_id = (select auth.uid()) and f.followee_id = a.user_id
      )
    )
    and (not following_only or a.user_id <> (select auth.uid()))
    and (before_created_at is null or (a.created_at, a.id) < (before_created_at, before_id))
  order by a.created_at desc, a.id desc
  limit least(greatest(page_size, 1), 100);
$$;

revoke execute on function public.get_feed(uuid, boolean, timestamptz, bigint, integer) from public, anon;
grant execute on function public.get_feed(uuid, boolean, timestamptz, bigint, integer) to authenticated;
