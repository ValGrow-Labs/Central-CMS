"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, Globe, Plus } from "lucide-react";
import { useCms } from "@/lib/cms-store";
import { WebsiteStatusBadge } from "@/components/StatusBadge";
import { getWebsiteDashboardPath, getWebsiteInitials } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";

export default function WebsitesPage() {
  const { websites, articles, categories, loading, canManageWebsite, toggleWebsiteActive } =
    useCms();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleToggle = async (id: string, name: string) => {
    setBusyId(id);
    try {
      await toggleWebsiteActive(id);
      toast.success(`Updated active status for ${name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update website status.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Websites</h1>
          <p className="text-sm text-gray-500">
            All five publications managed independently through this Central CMS.
          </p>
        </div>
        <Link
          href="/articles/new"
          className="inline-flex items-center gap-1.5 self-start rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          <Plus className="h-4 w-4" />
          <span>New Article</span>
        </Link>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-3.5">Website Name</th>
                <th className="px-5 py-3.5">Slug</th>
                <th className="px-5 py-3.5">Categories</th>
                <th className="px-5 py-3.5">Total</th>
                <th className="px-5 py-3.5">Published</th>
                <th className="px-5 py-3.5">Drafts</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {loading && websites.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-sm text-gray-500">
                    Loading websites...
                  </td>
                </tr>
              ) : (
                websites.map((site) => {
                  const siteArticles = articles.filter((a) => a.website_id === site.id);
                  const siteCategories = categories.filter((c) => c.website_id === site.id);
                  const publishedCount = siteArticles.filter((a) => a.status === "published").length;
                  const draftCount = siteArticles.filter((a) => a.status === "draft").length;
                  const canEdit = canManageWebsite(site.id);
                  const managePath = getWebsiteDashboardPath(site);

                  return (
                    <tr key={site.id} className="hover:bg-gray-50/70">
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-gray-200 bg-gray-100 text-xs font-semibold text-gray-700">
                            {site.logo_url ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={site.logo_url}
                                alt={site.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              getWebsiteInitials(site.name) || <Globe className="h-4 w-4" />
                            )}
                          </div>
                          <div>
                            <Link
                              href={managePath}
                              className="font-medium text-gray-900 hover:underline"
                            >
                              {site.name}
                            </Link>
                            <p className="text-xs text-gray-500">{site.primary_domain}</p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 font-mono text-xs text-gray-600">
                        {site.slug}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-700">
                        {siteCategories.length}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-700">
                        {siteArticles.length}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-700">{publishedCount}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-700">{draftCount}</td>
                      <td className="whitespace-nowrap px-5 py-4">
                        <WebsiteStatusBadge active={site.is_active} />
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!canEdit || busyId === site.id}
                            onClick={() => void handleToggle(site.id, site.name)}
                            className="rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {busyId === site.id
                              ? "Saving..."
                              : site.is_active
                              ? "Set Inactive"
                              : "Set Active"}
                          </button>
                          <Link
                            href={managePath}
                            className="inline-flex items-center gap-1 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
                          >
                            <span>Manage Website</span>
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
