-- Hardening after the final review.
--
-- 1. Review times come from the database clock, not the browser: a future-dated approval would
--    hide later rejections and never go stale, and a wrong browser clock had the same effect.
--    Trusted server roles (service role, SQL editor) may still set it, e.g. to backdate in tests.
-- 2. The public window never moves later: once set, published_at and expires_at can only stay or
--    move earlier, whatever the status. (Before, a direct update could restart the 5 days.)
-- 3. Tags and publishing logs are checked against the article's own website, not a website_id
--    the client sends; a tag must belong to the article's website.
-- 4. Signed-in staff can see the article-images objects of their websites. The Storage API needs
--    that to delete: without it, removing an image reported success and left the file public.

create function public.is_trusted_role()
returns boolean
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
    'service_role'
  ) = 'service_role';
$$;

create or replace function public.approvals_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select a.content_hash, a.website_id
    into new.content_hash, new.website_id
    from public.articles a
   where a.id = new.article_id;
  if not public.is_trusted_role() then
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

create or replace function public.articles_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  becoming_public boolean;
  live_content_edited boolean;
  latest record;
  reason text;
begin
  new.content_hash := public.article_content_hash(new);

  if tg_op = 'UPDATE' then
    if old.published_at is not null then
      new.published_at := least(coalesce(new.published_at, old.published_at), old.published_at);
    end if;
    if old.expires_at is not null then
      new.expires_at := least(coalesce(new.expires_at, old.expires_at), old.expires_at);
    end if;
  end if;

  if new.status = 'published' then
    becoming_public := tg_op = 'INSERT' or old.status is distinct from 'published';
    live_content_edited := tg_op = 'UPDATE'
      and old.status = 'published'
      and old.content_hash is distinct from new.content_hash;

    if becoming_public or live_content_edited then
      select a.decision, a.content_hash, a.website_id, a.reviewed_at
        into latest
        from public.approvals a
       where a.article_id = new.id
       order by a.reviewed_at desc, a.id desc
       limit 1;

      if not found then
        reason := 'no approval yet';
      elsif latest.decision <> 'approved' then
        reason := 'latest decision is ' || replace(latest.decision, '_', ' ');
      elsif latest.content_hash is distinct from new.content_hash then
        reason := 'content changed since approval';
      elsif latest.website_id is distinct from new.website_id then
        reason := 'approval was for another website';
      elsif latest.reviewed_at < now() - interval '7 days' then
        reason := 'approval is older than 7 days';
      end if;

      if reason is not null then
        raise exception 'Publishing needs a current approval: %', reason using errcode = 'P0001';
      end if;
    end if;

    new.published_at := coalesce(new.published_at, now());
    new.expires_at := least(
      coalesce(new.expires_at, new.published_at + interval '5 days'),
      new.published_at + interval '5 days'
    );
  end if;

  return new;
end;
$$;

create function public.tag_website_id(p_tag_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select website_id from public.website_tags where id = p_tag_id;
$$;

drop policy article_tags_select on public.article_tags;
drop policy article_tags_write on public.article_tags;

create policy article_tags_select on public.article_tags for select
  using (
    public.has_website_role(public.article_website_id(article_id), '{admin,editor,reviewer}')
    or exists (
      select 1 from public.articles a
      where a.id = article_id and public.article_is_public(a.status, a.published_at, a.expires_at)
    )
  );
create policy article_tags_write on public.article_tags for all
  using (public.has_website_role(public.article_website_id(article_id), '{admin,editor}'))
  with check (
    public.has_website_role(public.article_website_id(article_id), '{admin,editor}')
    and website_id = public.article_website_id(article_id)
    and public.tag_website_id(tag_id) = public.article_website_id(article_id)
  );

drop policy publishing_logs_insert on public.publishing_logs;
create policy publishing_logs_insert on public.publishing_logs for insert
  with check (
    public.has_website_role(public.article_website_id(article_id), '{admin,editor,reviewer}')
    and website_id = public.article_website_id(article_id)
  );

create policy article_images_select on storage.objects for select to authenticated
  using (
    bucket_id = 'article-images'
    and public.has_website_role(public.uuid_or_null((storage.foldername(name))[1]), '{admin,editor,reviewer}')
  );
