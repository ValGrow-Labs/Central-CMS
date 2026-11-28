"use client";

import React from "react";
import { SeoManagementPanel } from "@/components/panels/SeoManagementPanel";

export default function SeoManagementPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
          SEO Management
        </h1>
        <p className="text-sm text-gray-500">
          Configure search metadata, Open Graph, Twitter cards, structured data, sitemaps, and indexing per website.
        </p>
      </div>

      <SeoManagementPanel />
    </div>
  );
}
