-- Three feed rule changes:
--
-- 1. Adding a title straight to In Progress or Revisiting no longer posts
--    "added to In Progress". New titles post only for Completed, Dropped, On
--    Hold and Plan to Start, matching what a later status change posts.
--    Progress on the new title still posts "watched episode 1 of ..." as usual.
--
-- 2. Moving a title to On Hold now posts ("put a hold on ...").
--
-- 3. Progress merging is bounded. A raise extends the last progress post only
--    if that post was updated in the last 5 minutes (quick repeated taps) and
--    started less than an hour ago. Before, each merge restarted a 15-minute
--    window, so steady updates could grow one post indefinitely.

-- When a progress post was first created. created_at moves forward on every
-- merge (so the post stays at the top of the feed), so it can't tell us that.
alter table public.activities add column progress_started_at timestamptz;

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
    -- Same rule as status changes. Starting something shows up once progress
    -- does, so In Progress and Revisiting don't post here.
    if new.status not in ('completed', 'dropped', 'on_hold', 'planning') then
      return null;
    end if;
    event_kind := 'added';
  elsif new.status is distinct from old.status
    and new.status in ('completed', 'dropped', 'on_hold', 'planning') then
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
      and last_activity.created_at > now() - interval '5 minutes'
      -- Posts from before this column existed fall back to their last update.
      and coalesce(last_activity.progress_started_at, last_activity.created_at) > now() - interval '1 hour' then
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
       progress_from, progress_to, progress_started_at, created_at)
    values
      (new.user_id, new.sync_id, 'progress', new.status, new.title, new.media_type,
       new.manga_origin, new.cover_image_url, old_progress + 1, new_progress,
       now(), least(new.updated_at, now()));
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
