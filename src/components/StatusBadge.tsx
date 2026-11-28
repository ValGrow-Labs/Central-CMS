import { ArticleStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<ArticleStatus, { label: string; classes: string }> = {
  published: {
    label: "Published",
    classes: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  },
  draft: {
    label: "Draft",
    classes: "bg-gray-100 text-gray-700 ring-gray-200",
  },
  pending_review: {
    label: "Pending Review",
    classes: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  approved: {
    label: "Approved",
    classes: "bg-blue-50 text-blue-700 ring-blue-200",
  },
  scheduled: {
    label: "Scheduled",
    classes: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  },
  changes_requested: {
    label: "Changes Requested",
    classes: "bg-orange-50 text-orange-700 ring-orange-200",
  },
  rejected: {
    label: "Rejected",
    classes: "bg-red-50 text-red-700 ring-red-200",
  },
  archived: {
    label: "Archived",
    classes: "bg-gray-100 text-gray-500 ring-gray-200",
  },
};

export function ArticleStatusBadge({ status }: { status: ArticleStatus }) {
  const config = STATUS_STYLES[status] ?? STATUS_STYLES.draft;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        config.classes
      )}
    >
      {config.label}
    </span>
  );
}

export function WebsiteStatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        active
          ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
          : "bg-gray-100 text-gray-600 ring-gray-200"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          active ? "bg-emerald-600" : "bg-gray-400"
        )}
      />
      {active ? "Active" : "Inactive"}
    </span>
  );
}
