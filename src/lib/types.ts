export type ArticleStatus =
  | "draft"
  | "pending_review"
  | "approved"
  | "changes_requested"
  | "rejected"
  | "scheduled"
  | "published"
  | "archived";

export type UserRole = "super_admin" | "admin" | "editor" | "reviewer";
export type WebsiteRole = "admin" | "editor" | "reviewer";

export interface Website {
  id: string;
  name: string;
  slug: string;
  primary_domain: string;
  description: string | null;
  logo_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebsiteDomain {
  id: string;
  website_id: string;
  domain: string;
  is_primary: boolean;
  is_active: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  website_id: string;
  name: string;
  slug: string;
  description: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface WebsiteTag {
  id: string;
  website_id: string;
  name: string;
  slug: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
}

export interface MediaAsset {
  id: string;
  website_id: string;
  file_name: string;
  storage_path: string;
  public_url: string;
  mime_type: string | null;
  file_size: number | null;
  alt_text: string | null;
  caption: string | null;
  uploaded_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ArticleStructuredData {
  schema_type?: "NewsArticle" | "Article" | "BlogPosting" | "TechArticle";
  headline?: string;
  section?: string;
  publisher_name?: string;
  author_name?: string;
  keywords?: string;
  focus_keyword?: string;
}

export interface Article {
  id: string;
  assignment_id: string | null;
  story_id: string | null;
  website_id: string;
  category_id: string | null;
  title: string;
  slug: string;
  excerpt: string | null;
  content: unknown;
  featured_image: string | null;
  image_alt: string | null;
  author: string | null;
  seo_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image: string | null;
  twitter_title: string | null;
  twitter_description: string | null;
  structured_data: ArticleStructuredData | null;
  allow_indexing: boolean;
  include_in_sitemap: boolean;
  status: ArticleStatus;
  scheduled_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  tag_ids?: string[];
}

export interface ArticleInput {
  website_id: string;
  category_id: string | null;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  featured_image: string | null;
  image_alt: string | null;
  author: string | null;
  seo_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image: string | null;
  twitter_title: string | null;
  twitter_description: string | null;
  structured_data: ArticleStructuredData | null;
  allow_indexing: boolean;
  include_in_sitemap: boolean;
  status: ArticleStatus;
  scheduled_at: string | null;
  published_at: string | null;
  tag_ids?: string[];
}

export interface ApprovalRecord {
  id: string;
  article_id: string;
  reviewer_id: string;
  decision: "approved" | "rejected" | "changes_requested";
  comments: string | null;
  reviewed_at: string;
}

export interface PublishingLog {
  id: string;
  article_id: string;
  website_id: string;
  action: "publish" | "update" | "unpublish" | "schedule";
  status: "pending" | "success" | "failed";
  idempotency_key: string | null;
  response_details: Record<string, unknown>;
  error_message: string | null;
  attempted_at: string;
  completed_at: string | null;
}

export interface WebsiteSettingsPayload {
  tagline?: string;
  default_author?: string;
  language?: string;
  timezone?: string;
  contact_email?: string;
  twitter_handle?: string;
  seo_title_suffix?: string;
  default_meta_description?: string;
  default_og_image?: string;
  sitemap_enabled?: boolean;
  allow_indexing?: boolean;
  robots_txt_notes?: string;
  publisher_name?: string;
  publisher_logo?: string;
}

export interface WebsiteSettingsRecord {
  id: string;
  website_id: string;
  settings: WebsiteSettingsPayload;
  updated_at: string;
}

export interface UserProfile {
  id: string;
  full_name: string | null;
  role: UserRole;
  is_active: boolean;
}

export interface WebsiteMembership {
  id: string;
  user_id: string;
  website_id: string;
  role: WebsiteRole;
  is_active: boolean;
}

export interface CmsSettings {
  defaultAuthor: string;
  autoSlug: boolean;
}
