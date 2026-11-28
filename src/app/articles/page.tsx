"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArticlesPanel } from "@/components/panels/ArticlesPanel";

function ArticlesContent() {
  const searchParams = useSearchParams();
  const initialWebsite = searchParams.get("website") || "all";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Articles</h1>
        <p className="text-sm text-gray-500">
          Create, edit, schedule, publish, and manage articles across all five websites.
        </p>
      </div>

      <ArticlesPanel initialWebsiteFilter={initialWebsite} />
    </div>
  );
}

export default function ArticlesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl rounded-lg border border-gray-200 bg-white p-8 text-sm text-gray-500">
          Loading articles...
        </div>
      }
    >
      <ArticlesContent />
    </Suspense>
  );
}
