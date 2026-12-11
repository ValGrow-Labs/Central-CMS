-- Publish rules. The CMS app never blocks publishing itself (the Publishing page shows Publish on
-- every unpublished article), so these triggers are what keep unreviewed content off the public sites.
--
-- 1. content_hash: a hash of what a reviewer approves. Approvals record the hash at review time.
-- 2. Publishing (or editing a live article's content) needs the latest approval to be 'approved',
--    for the same content and website, and at most 7 days old.
-- 3. Expiry: public for 5 days from the first publication; republishing never extends it.
--    Mirrored in src/lib/review.ts (VISIBILITY_DAYS) for display.

create function public.article_content_hash(a public.articles)
returns text
language sql
immutable
as $$
  select md5(concat_ws(
    chr(31),
    a.title,
    a.slug,
    coalesce(a.excerpt, ''),
    coalesce(a.content, ''),
    a.website_id::text,
    coalesce(a.category_id::text, '')
  ));
$$;

create function public.articles_before_write()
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

create trigger articles_before_write
  before insert or update on public.articles
  for each row execute function public.articles_before_write();

-- Approvals always describe the article as it is at review time, whatever the client sends.
create function public.approvals_before_insert()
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
  return new;
end;
$$;

create trigger approvals_before_insert
  before insert on public.approvals
  for each row execute function public.approvals_before_insert();
