"use client";

import React from "react";
import { PublishingWorkflowPanel } from "@/components/panels/PublishingWorkflowPanel";

export default function PublishingPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
          Publishing Workflow
        </h1>
        <p className="text-sm text-gray-500">
          Review, approve, schedule, and publish articles across the editorial pipeline: Draft &rarr; Pending Approval &rarr; Approved &rarr; Published.
        </p>
      </div>

      <PublishingWorkflowPanel />
    </div>
  );
}
