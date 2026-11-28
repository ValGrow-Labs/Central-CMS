"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCms } from "@/lib/cms-store";
import { findWebsiteBySlugParam, getWebsiteDashboardPath } from "@/lib/utils";
import { ArticleForm } from "@/components/ArticleForm";

export default function WebsiteEditArticlePage() {
  const params = useParams<{ slug: string; id: string }>();
  const { websites, getArticleById, loading } = useCms();

  const website = useMemo(
    () => (params?.slug ? findWebsiteBySlugParam(websites, params.slug) : undefined),
    [params?.slug, websites]
  );
  const article = params?.id ? getArticleById(params.id) : undefined;

  if (loading && (!website || !article)) {
    return (
      <div className="mx-auto max-w-5xl rounded-lg border border-gray-200 bg-white p-8 text-sm text-gray-500">
        Loading article...
      </div>
    );
  }

  if (!website || !article || article.website_id !== website.id) {
    return (
      <div className="mx-auto max-w-2xl rounded-lg border border-gray-200 bg-white p-8 text-center space-y-3">
        <h1 className="text-lg font-semibold text-gray-900">Article not found</h1>
        <p className="text-sm text-gray-500">
          This article does not exist or does not belong to {website?.name || "this website"}.
        </p>
        <Link
          href={website ? getWebsiteDashboardPath(website) : "/"}
          className="inline-flex items-center rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          Back to Website Admin
        </Link>
      </div>
    );
  }

  const basePath = getWebsiteDashboardPath(website);

  return (
    <ArticleForm
      existingArticle={article}
      lockedWebsiteId={website.id}
      backHref={basePath}
      editBasePath={`${basePath}/articles`}
    />
  );
}
