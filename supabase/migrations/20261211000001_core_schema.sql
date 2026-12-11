-- Core schema for the Central CMS.
-- Column shapes follow src/lib/types.ts. Publish rules, RLS and automation tables live in later migrations.

create extension if not exists pgcrypto;

-- Websites --------------------------------------------------------------------------------------

create table public.websites (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  primary_domain text not null,
  description text,
  logo_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.website_domains (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites (id) on delete cascade,
  domain text not null unique,
  is_primary boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.website_settings (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null unique references public.websites (id) on delete cascade,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.website_categories (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites (id) on delete cascade,
  name text not null,
  slug text not null,
  description text,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (website_id, slug)
);

create table public.website_tags (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites (id) on delete cascade,
  name text not null,
  slug text not null,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (website_id, slug)
);

-- People ----------------------------------------------------------------------------------------

create table public.user_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role text not null default 'editor' check (role in ('super_admin', 'admin', 'editor', 'reviewer')),
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.website_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles (id) on delete cascade,
  website_id uuid not null references public.websites (id) on delete cascade,
  role text not null check (role in ('admin', 'editor', 'reviewer')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, website_id)
);

-- Every new login gets a profile: an inactive editor until a super admin activates it.
create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_profiles (id, full_name)
  values (new.id, nullif(new.raw_user_meta_data ->> 'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Articles --------------------------------------------------------------------------------------

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid,
  story_id uuid,
  website_id uuid not null references public.websites (id) on delete cascade,
  -- Default constraint name articles_category_id_fkey is relied on by PUBLIC_ARTICLE_SELECT.
  category_id uuid references public.website_categories (id) on delete set null,
  title text not null,
  slug text not null,
  excerpt text,
  content text not null default '',
  featured_image text,
  image_alt text,
  author text,
  seo_title text,
  meta_description text,
  canonical_url text,
  og_title text,
  og_description text,
  og_image text,
  twitter_title text,
  twitter_description text,
  structured_data jsonb,
  allow_indexing boolean not null default true,
  include_in_sitemap boolean not null default true,
  status text not null default 'draft' check (
    status in ('draft', 'pending_review', 'approved', 'changes_requested', 'rejected', 'scheduled', 'published', 'archived')
  ),
  scheduled_at timestamptz,
  published_at timestamptz,
  expires_at timestamptz,
  content_hash text,
  generation_meta jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (website_id, slug)
);

create index articles_website_status_published_idx
  on public.articles (website_id, status, published_at desc);

create table public.article_tags (
  article_id uuid not null references public.articles (id) on delete cascade,
  tag_id uuid not null references public.website_tags (id) on delete cascade,
  website_id uuid not null references public.websites (id) on delete cascade,
  primary key (article_id, tag_id)
);

create table public.article_sources (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  source_url text not null,
  source_title text,
  publisher text,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create index article_sources_source_url_idx on public.article_sources (source_url);
create index article_sources_article_idx on public.article_sources (article_id);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  reviewer_id uuid references public.user_profiles (id) on delete set null,
  decision text not null check (decision in ('approved', 'rejected', 'changes_requested')),
  comments text,
  reviewed_at timestamptz not null default now(),
  content_hash text,
  website_id uuid
);

create index approvals_article_reviewed_idx on public.approvals (article_id, reviewed_at desc);

create table public.publishing_logs (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles (id) on delete cascade,
  website_id uuid not null references public.websites (id) on delete cascade,
  action text not null check (action in ('publish', 'update', 'unpublish', 'schedule')),
  status text not null default 'pending' check (status in ('pending', 'success', 'failed')),
  idempotency_key text,
  response_details jsonb not null default '{}'::jsonb,
  error_message text,
  attempted_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.media_assets (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites (id) on delete cascade,
  file_name text not null,
  storage_path text not null,
  public_url text not null,
  mime_type text,
  file_size bigint,
  alt_text text,
  caption text,
  uploaded_by uuid references public.user_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
