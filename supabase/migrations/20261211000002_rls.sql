-- Row-level security for every CMS table, plus the article-images storage bucket.
-- Roles: an active super_admin can do everything; other users act through website_memberships.
-- Anonymous visitors (the public API) can read active sites and live published articles only.

-- Helper functions --------------------------------------------------------------------------------

create function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_profiles
    where id = auth.uid() and is_active and role = 'super_admin'
  );
$$;

create function public.has_website_role(p_website_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_super_admin() or exists (
    select 1
    from public.website_memberships m
    join public.user_profiles p on p.id = m.user_id
    where m.user_id = auth.uid()
      and m.website_id = p_website_id
      and m.is_active
      and p.is_active
      and m.role = any (p_roles)
  );
$$;

-- Website of an article, read past RLS (used by policies on child tables).
create function public.article_website_id(p_article_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select website_id from public.articles where id = p_article_id;
$$;

-- The public visibility rule. Mirrored in src/lib/review.ts (expiryState) and the public API filters.
create function public.article_is_public(p_status text, p_published_at timestamptz, p_expires_at timestamptz)
returns boolean
language sql
stable
as $$
  select p_status = 'published' and p_published_at <= now() and p_expires_at > now();
$$;

create function public.uuid_or_null(p_text text)
returns uuid
language sql
immutable
as $$
  select case
    when p_text ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then p_text::uuid
  end;
$$;

-- Enable RLS --------------------------------------------------------------------------------------

alter table public.websites enable row level security;
alter table public.website_domains enable row level security;
alter table public.website_settings enable row level security;
alter table public.website_categories enable row level security;
alter table public.website_tags enable row level security;
alter table public.user_profiles enable row level security;
alter table public.website_memberships enable row level security;
alter table public.articles enable row level security;
alter table public.article_tags enable row level security;
alter table public.article_sources enable row level security;
alter table public.approvals enable row level security;
alter table public.publishing_logs enable row level security;
alter table public.media_assets enable row level security;

-- Websites and their configuration ----------------------------------------------------------------

create policy websites_select on public.websites for select
  using (is_active or public.has_website_role(id, '{admin,editor,reviewer}'));
create policy websites_insert on public.websites for insert
  with check (public.is_super_admin());
create policy websites_update on public.websites for update
  using (public.has_website_role(id, '{admin}'))
  with check (public.has_website_role(id, '{admin}'));
create policy websites_delete on public.websites for delete
  using (public.is_super_admin());

create policy website_domains_select on public.website_domains for select
  using (is_active or public.has_website_role(website_id, '{admin,editor,reviewer}'));
create policy website_domains_write on public.website_domains for all
  using (public.has_website_role(website_id, '{admin}'))
  with check (public.has_website_role(website_id, '{admin}'));

create policy website_categories_select on public.website_categories for select
  using (is_active or public.has_website_role(website_id, '{admin,editor,reviewer}'));
create policy website_categories_write on public.website_categories for all
  using (public.has_website_role(website_id, '{admin}'))
  with check (public.has_website_role(website_id, '{admin}'));

create policy website_tags_select on public.website_tags for select
  using (is_active or public.has_website_role(website_id, '{admin,editor,reviewer}'));
create policy website_tags_write on public.website_tags for all
  using (public.has_website_role(website_id, '{admin,editor}'))
  with check (public.has_website_role(website_id, '{admin,editor}'));

create policy website_settings_select on public.website_settings for select
  using (public.has_website_role(website_id, '{admin,editor,reviewer}'));
create policy website_settings_write on public.website_settings for all
  using (public.has_website_role(website_id, '{admin}'))
  with check (public.has_website_role(website_id, '{admin}'));

-- People ------------------------------------------------------------------------------------------

create policy user_profiles_select on public.user_profiles for select
  using (id = auth.uid() or public.is_super_admin());
create policy user_profiles_update on public.user_profiles for update
  using (public.is_super_admin())
  with check (public.is_super_admin());

create policy website_memberships_select on public.website_memberships for select
  using (user_id = auth.uid() or public.is_super_admin());
create policy website_memberships_write on public.website_memberships for all
  using (public.is_super_admin())
  with check (public.is_super_admin());

-- Articles and related rows -----------------------------------------------------------------------

create policy articles_select on public.articles for select
  using (
    public.article_is_public(status, published_at, expires_at)
    or public.has_website_role(website_id, '{admin,editor,reviewer}')
  );
create policy articles_insert on public.articles for insert
  with check (public.has_website_role(website_id, '{admin,editor}'));
create policy articles_update on public.articles for update
  using (public.has_website_role(website_id, '{admin,editor,reviewer}'))
  with check (public.has_website_role(website_id, '{admin,editor,reviewer}'));
create policy articles_delete on public.articles for delete
  using (public.has_website_role(website_id, '{admin,editor}'));

create policy article_tags_select on public.article_tags for select
  using (
    public.has_website_role(website_id, '{admin,editor,reviewer}')
    or exists (
      select 1 from public.articles a
      where a.id = article_id and public.article_is_public(a.status, a.published_at, a.expires_at)
    )
  );
create policy article_tags_write on public.article_tags for all
  using (public.has_website_role(website_id, '{admin,editor}'))
  with check (public.has_website_role(website_id, '{admin,editor}'));

create policy article_sources_select on public.article_sources for select
  using (public.has_website_role(public.article_website_id(article_id), '{admin,editor,reviewer}'));
create policy article_sources_write on public.article_sources for all
  using (public.has_website_role(public.article_website_id(article_id), '{admin,editor}'))
  with check (public.has_website_role(public.article_website_id(article_id), '{admin,editor}'));

create policy approvals_select on public.approvals for select
  using (public.has_website_role(public.article_website_id(article_id), '{admin,editor,reviewer}'));
create policy approvals_insert on public.approvals for insert
  with check (
    reviewer_id = auth.uid()
    and public.has_website_role(public.article_website_id(article_id), '{admin,reviewer}')
  );

create policy publishing_logs_select on public.publishing_logs for select
  using (public.has_website_role(website_id, '{admin,editor,reviewer}'));
create policy publishing_logs_insert on public.publishing_logs for insert
  with check (public.has_website_role(website_id, '{admin,editor,reviewer}'));

create policy media_assets_select on public.media_assets for select
  using (public.has_website_role(website_id, '{admin,editor,reviewer}'));
create policy media_assets_write on public.media_assets for all
  using (public.has_website_role(website_id, '{admin,editor}'))
  with check (public.has_website_role(website_id, '{admin,editor}'));

-- Storage: public bucket; files live under "<website_id>/..." (see cms-store.tsx uploadMedia) -----

insert into storage.buckets (id, name, public)
values ('article-images', 'article-images', true)
on conflict (id) do nothing;

create policy article_images_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'article-images'
    and public.has_website_role(public.uuid_or_null((storage.foldername(name))[1]), '{admin,editor}')
  );
create policy article_images_update on storage.objects for update to authenticated
  using (
    bucket_id = 'article-images'
    and public.has_website_role(public.uuid_or_null((storage.foldername(name))[1]), '{admin,editor}')
  );
create policy article_images_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'article-images'
    and public.has_website_role(public.uuid_or_null((storage.foldername(name))[1]), '{admin,editor}')
  );
