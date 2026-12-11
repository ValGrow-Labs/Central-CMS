-- Automation support: memory of stories already looked at, a run lock, and the daily cleanup.
-- Only the service role (the automation and cleanup scripts) can touch any of this.

create table public.automation_seen_items (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites (id) on delete cascade,
  source_url text not null,
  outcome text not null check (outcome in ('drafted', 'off_topic', 'refused', 'truncated', 'too_thin', 'failed')),
  seen_at timestamptz not null default now(),
  unique (website_id, source_url)
);

create index automation_seen_items_seen_at_idx on public.automation_seen_items (seen_at);

create table public.automation_locks (
  name text primary key,
  locked_until timestamptz not null
);

-- RLS on with no policies: invisible to anon and logged-in users; the service role bypasses RLS.
alter table public.automation_seen_items enable row level security;
alter table public.automation_locks enable row level security;
revoke all on table public.automation_seen_items, public.automation_locks from anon, authenticated;

-- Returns true if the caller now holds the lock. A lock left behind by a crashed run stops
-- blocking once locked_until passes.
create function public.try_acquire_automation_lock(p_name text, p_ttl_seconds integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  acquired boolean;
begin
  insert into public.automation_locks as l (name, locked_until)
  values (p_name, now() + make_interval(secs => p_ttl_seconds))
  on conflict (name) do update
    set locked_until = excluded.locked_until
    where l.locked_until < now()
  returning true into acquired;
  return coalesce(acquired, false);
end;
$$;

create function public.release_automation_lock(p_name text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.automation_locks where name = p_name;
$$;

-- Daily cleanup (5-day retention). Related sources, tags, approvals and publishing logs go with
-- their article through on delete cascade. Never touches drafts written by people or media files.
create function public.cleanup_expired_content(p_now timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  n_expired integer;
  n_drafts integer;
  n_seen integer;
begin
  delete from public.articles
   where status = 'published' and expires_at <= p_now;
  get diagnostics n_expired = row_count;

  delete from public.articles
   where generation_meta ->> 'created_by' = 'backend'
     and status not in ('published', 'scheduled')
     and created_at < p_now - interval '5 days';
  get diagnostics n_drafts = row_count;

  delete from public.automation_seen_items
   where seen_at < p_now - interval '14 days';
  get diagnostics n_seen = row_count;

  return jsonb_build_object(
    'expired_published', n_expired,
    'stale_ai_drafts', n_drafts,
    'old_seen_items', n_seen
  );
end;
$$;

revoke execute on function public.try_acquire_automation_lock(text, integer) from public, anon, authenticated;
revoke execute on function public.release_automation_lock(text) from public, anon, authenticated;
revoke execute on function public.cleanup_expired_content(timestamptz) from public, anon, authenticated;
grant execute on function public.try_acquire_automation_lock(text, integer) to service_role;
grant execute on function public.release_automation_lock(text) to service_role;
grant execute on function public.cleanup_expired_content(timestamptz) to service_role;
