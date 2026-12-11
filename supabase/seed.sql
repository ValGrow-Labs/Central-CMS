-- Starter data: the five websites, their primary domains, settings and categories.
-- Domains ending in .example are placeholders: edit them in the CMS (Websites / Settings) once known.
-- Safe to run once on a fresh database (Coolify: run after the migrations in Studio's SQL editor).

with sites (name, slug, primary_domain, description, timezone) as (
  values
    ('AI Watch MENA', 'ai-watch-mena', 'ai-watch-mena.example', 'Artificial intelligence news and policy across the Middle East and North Africa.', 'Asia/Dubai'),
    ('Dubai Startups Daily', 'dubai-startups-daily', 'dubai-startups-daily.example', 'Daily news on startups, founders and funding in Dubai and the UAE.', 'Asia/Dubai'),
    ('Gulf SaaS Review', 'gulf-saas-review', 'gulfsaasreview.com', 'SaaS and B2B software companies, funding and launches in the GCC.', 'Asia/Dubai'),
    ('MENA Cyber Wire', 'mena-cyberwire', 'mena-cyberwire.example', 'Cybersecurity threats, incidents and policy affecting the Middle East and North Africa.', 'Asia/Dubai'),
    ('Saudi Future Tech', 'saudi-future-tech', 'saudifuturetech.com', 'Technology, startups and Vision 2030 transformation in Saudi Arabia.', 'Asia/Riyadh')
),
inserted as (
  insert into public.websites (name, slug, primary_domain, description)
  select name, slug, primary_domain, description from sites
  returning id, name, slug, primary_domain
),
domains as (
  insert into public.website_domains (website_id, domain, is_primary)
  select id, primary_domain, true from inserted
)
insert into public.website_settings (website_id, settings)
select i.id,
       jsonb_build_object(
         'default_author', i.name || ' Staff',
         'language', 'en',
         'timezone', s.timezone,
         'publisher_name', i.name,
         'sitemap_enabled', true,
         'allow_indexing', true
       )
from inserted i join sites s on s.slug = i.slug;

insert into public.website_categories (website_id, name, slug, display_order)
select w.id, c.name, c.slug, c.display_order
from public.websites w
join (
  values
    ('ai-watch-mena', 'Generative AI', 'generative-ai', 1),
    ('ai-watch-mena', 'Policy & Regulation', 'policy-regulation', 2),
    ('ai-watch-mena', 'AI in Business', 'ai-in-business', 3),
    ('dubai-startups-daily', 'Funding', 'funding', 1),
    ('dubai-startups-daily', 'Launches', 'launches', 2),
    ('dubai-startups-daily', 'Ecosystem', 'ecosystem', 3),
    ('gulf-saas-review', 'Funding & Deals', 'funding-deals', 1),
    ('gulf-saas-review', 'Product Launches', 'product-launches', 2),
    ('gulf-saas-review', 'Enterprise Software', 'enterprise-software', 3),
    ('mena-cyberwire', 'Threats & Incidents', 'threats-incidents', 1),
    ('mena-cyberwire', 'Vulnerabilities', 'vulnerabilities', 2),
    ('mena-cyberwire', 'Policy & Compliance', 'policy-compliance', 3),
    ('saudi-future-tech', 'Vision 2030', 'vision-2030', 1),
    ('saudi-future-tech', 'Startups & Investment', 'startups-investment', 2),
    ('saudi-future-tech', 'AI & Deep Tech', 'ai-deep-tech', 3)
) as c (site_slug, name, slug, display_order) on c.site_slug = w.slug;
