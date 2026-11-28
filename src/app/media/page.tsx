"use client";

import React from "react";
import { MediaLibraryPanel } from "@/components/panels/MediaLibraryPanel";

export default function MediaLibraryPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Media Library</h1>
        <p className="text-sm text-gray-500">
          Upload, search, edit alt text, and manage images in Supabase Storage across all websites.
        </p>
      </div>

      <MediaLibraryPanel />
    </div>
  );
}
