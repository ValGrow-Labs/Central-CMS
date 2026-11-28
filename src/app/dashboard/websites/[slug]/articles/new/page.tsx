"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCms } from "@/lib/cms-store";
import { findWebsiteBySlugParam, getWebsiteDashboardPath } from "@/lib/utils";
import { ArticleForm } from "@/components/ArticleForm";

export default function WebsiteNewArticlePage() {
  const params = useParams<{ slug: string }>();
  const { websites, loading } = useCms();

  const website = useMemo(
    () => (params?.slug ? findWebsiteBySlugParam(websites, params.slug) : undefined),
    [params?.slug, websites]
  );

  if (loading && !website) {
    return (
      <div className="mx-auto max-w-5xl rounded-lg border border-gray-200 bg-white p-8 text-sm text-gray-500">
        Loading website editor...
      </div>
    );
  }

  if (!website) {
    return (
      <div className="mx-auto max-w-2xl rounded-lg border border-gray-200 bg-white p-8 text-center space-y-3">
        <h1 className="text-lg font-semibold text-gray-900">Website Not Found</h1>
        <Link
          href="/"
          className="inline-flex items-center rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const basePath = getWebsiteDashboardPath(website);

  return (
    <ArticleForm
      lockedWebsiteId={website.id}
      backHref={basePath}
      editBasePath={`${basePath}/articles`}
    />
  );
}
