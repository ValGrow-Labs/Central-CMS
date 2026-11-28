"use client";

import React from "react";
import { CategoriesTagsPanel } from "@/components/panels/CategoriesTagsPanel";

export default function CategoriesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
          Categories &amp; Tags
        </h1>
        <p className="text-sm text-gray-500">
          Manage categories and tags independently for each of the five websites.
        </p>
      </div>

      <CategoriesTagsPanel />
    </div>
  );
}
