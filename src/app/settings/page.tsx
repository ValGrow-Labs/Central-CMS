"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Save } from "lucide-react";
import { useCms } from "@/lib/cms-store";
import { getWebsiteDashboardPath } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";

export default function SettingsPage() {
  const { websites, settings, userEmail, userId, profile, updateSettings } = useCms();
  const toast = useToast();
  const [defaultAuthor, setDefaultAuthor] = useState(settings.defaultAuthor);
  const [autoSlug, setAutoSlug] = useState(settings.autoSlug);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({ defaultAuthor: defaultAuthor.trim() || "Editorial Desk", autoSlug });
    toast.success("Editorial preferences saved.");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Settings</h1>
        <p className="text-sm text-gray-500">
          Global editorial preferences, Supabase connection status, and centralized content API endpoints.
        </p>
      </div>

      {/* Supabase Connected Status */}
      <section className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          <div className="space-y-1.5 text-sm">
            <h2 className="font-semibold text-emerald-950">
              Connected to Supabase PostgreSQL, Auth &amp; Storage
            </h2>
            <p className="text-emerald-900">
              Using existing tables (<code>websites</code>, <code>website_categories</code>,{" "}
              <code>website_settings</code>, <code>articles</code>, <code>approvals</code>,{" "}
              <code>publishing_logs</code>) plus <code>website_tags</code> and{" "}
              <code>media_assets</code> with Row Level Security and the{" "}
              <code>article-images</code> Storage bucket.
            </p>
            <p className="text-xs text-emerald-800">
              Signed in as <span className="font-medium">{userEmail || "—"}</span> (User ID:{" "}
              <code className="text-[11px]">{userId || "—"}</code>, Role:{" "}
              <code className="text-[11px]">{profile?.role || "editor"}</code>)
            </p>
          </div>
        </div>
      </section>

      {/* Per-Website Settings Shortcuts */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-semibold text-gray-900">
          Per-Website Configuration
        </h2>
        <p className="text-xs text-gray-500">
          Website domain, logo, tagline, timezone, and SEO defaults are managed separately for each website:
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {websites.map((site) => (
            <Link
              key={site.id}
              href={`${getWebsiteDashboardPath(site)}?tab=settings`}
              className="flex items-center justify-between rounded-md border border-gray-200 px-3.5 py-2.5 text-sm hover:bg-gray-50"
            >
              <span className="font-medium text-gray-900">{site.name}</span>
              <span className="text-xs text-gray-500">{site.primary_domain} &rarr;</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Public API Endpoints Reference */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3">
        <h2 className="text-base font-semibold text-gray-900">
          Centralized Public Read API (Published Content Only)
        </h2>
        <p className="text-xs text-gray-500">
          The five external websites can consume these read-only endpoints (enforced by RLS and API
          filters to return only active websites and <code>published</code> articles):
        </p>
        <div className="space-y-2 rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-800">
          <p>
            GET /api/public/articles?website=&lt;slug-or-domain-or-id&gt;&amp;category=&lt;slug&gt;&amp;tag=&lt;slug&gt;&amp;search=&lt;q&gt;&amp;limit=20&amp;offset=0
          </p>
          <p>GET /api/public/articles/&lt;slug&gt;?website=&lt;slug-or-domain-or-id&gt;</p>
          <p>GET /api/public/categories?website=&lt;slug-or-domain-or-id&gt;</p>
          <p>GET /api/public/tags?website=&lt;slug-or-domain-or-id&gt;</p>
          <p>GET /api/public/sitemap?website=&lt;slug-or-domain-or-id&gt;</p>
        </div>
      </section>

      {/* Editorial Settings */}
      <form
        onSubmit={handleSave}
        className="rounded-lg border border-gray-200 bg-white p-5 space-y-5"
      >
        <h2 className="text-base font-semibold text-gray-900">Editorial Defaults</h2>

        <div>
          <label htmlFor="default-author" className="block text-sm font-medium text-gray-700">
            Default Author Name
          </label>
          <input
            id="default-author"
            type="text"
            value={defaultAuthor}
            onChange={(e) => setDefaultAuthor(e.target.value)}
            className="mt-1.5 w-full max-w-md rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
          />
          <p className="mt-1 text-xs text-gray-500">
            Pre-filled when creating a new article.
          </p>
        </div>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={autoSlug}
            onChange={(e) => setAutoSlug(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-gray-300 text-gray-900 focus:ring-gray-900"
          />
          <span>
            <span className="block text-sm font-medium text-gray-900">
              Auto-generate URL slugs from article titles
            </span>
            <span className="block text-xs text-gray-500">
              Automatically updates the slug field while typing a new title unless manually edited.
            </span>
          </span>
        </label>

        <div className="flex justify-end border-t border-gray-200 pt-4">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
          >
            <Save className="h-4 w-4" />
            <span>Save Settings</span>
          </button>
        </div>
      </form>
    </div>
  );
}
