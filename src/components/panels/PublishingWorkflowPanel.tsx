"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  MessageSquareWarning,
  Send,
  ThumbsUp,
  Undo2,
  XCircle,
} from "lucide-react";
import { useCms } from "@/lib/cms-store";
import { Article, ArticleStatus } from "@/lib/types";
import { formatDateTime, getWebsiteDashboardPath, toDateTimeLocalValue } from "@/lib/utils";
import { ArticleStatusBadge } from "@/components/StatusBadge";
import { useToast } from "@/components/ToastProvider";

interface PublishingWorkflowPanelProps {
  lockedWebsiteId?: string;
}

const STAGES: Array<{ key: ArticleStatus; label: string }> = [
  { key: "draft", label: "Draft" },
  { key: "pending_review", label: "Pending Approval" },
  { key: "approved", label: "Approved" },
  { key: "scheduled", label: "Scheduled" },
  { key: "published", label: "Published" },
  { key: "changes_requested", label: "Changes Requested" },
];

export function PublishingWorkflowPanel({
  lockedWebsiteId,
}: PublishingWorkflowPanelProps) {
  const {
    websites,
    articles,
    approvals,
    publishingLogs,
    canApproveWebsite,
    transitionArticleStatus,
  } = useCms();
  const toast = useToast();

  const [websiteFilter, setWebsiteFilter] = useState<string>(
    lockedWebsiteId || "all"
  );
  const [stageFilter, setStageFilter] = useState<"all" | ArticleStatus>("pending_review");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Schedule modal state
  const [scheduleTarget, setScheduleTarget] = useState<Article | null>(null);
  const [scheduleInput, setScheduleInput] = useState("");

  // Review note modal state
  const [reviewTarget, setReviewTarget] = useState<{
    article: Article;
    decision: "approved" | "changes_requested" | "rejected";
  } | null>(null);
  const [reviewComment, setReviewComment] = useState("");

  const effectiveWebsiteFilter = lockedWebsiteId || websiteFilter;

  const scopedArticles = useMemo(() => {
    return articles.filter((a) =>
      effectiveWebsiteFilter === "all" ? true : a.website_id === effectiveWebsiteFilter
    );
  }, [articles, effectiveWebsiteFilter]);

  const stageCounts = useMemo(() => {
    const counts: Record<string, number> = { all: scopedArticles.length };
    for (const s of STAGES) counts[s.key] = 0;
    for (const a of scopedArticles) {
      counts[a.status] = (counts[a.status] || 0) + 1;
    }
    return counts;
  }, [scopedArticles]);

  const filteredArticles = useMemo(() => {
    return scopedArticles
      .filter((a) => (stageFilter === "all" ? true : a.status === stageFilter))
      .sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  }, [scopedArticles, stageFilter]);

  const scopedLogs = useMemo(() => {
    return publishingLogs
      .filter((l) =>
        effectiveWebsiteFilter === "all" ? true : l.website_id === effectiveWebsiteFilter
      )
      .slice(0, 12);
  }, [effectiveWebsiteFilter, publishingLogs]);

  const runTransition = async (
    article: Article,
    nextStatus: ArticleStatus,
    options?: { scheduledAt?: string | null; comment?: string | null }
  ) => {
    setBusyId(article.id);
    try {
      await transitionArticleStatus({
        articleId: article.id,
        nextStatus,
        scheduledAt: options?.scheduledAt,
        comment: options?.comment,
      });
      toast.success(`"${article.title}" moved to ${nextStatus.replace("_", " ")}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update workflow status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTarget || !scheduleInput) return;
    const iso = new Date(scheduleInput).toISOString();
    await runTransition(scheduleTarget, "scheduled", { scheduledAt: iso });
    setScheduleTarget(null);
    setScheduleInput("");
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    await runTransition(reviewTarget.article, reviewTarget.decision, {
      comment: reviewComment.trim() || null,
    });
    setReviewTarget(null);
    setReviewComment("");
  };

  return (
    <div className="space-y-6">
      {/* Workflow Stage Filter Strip */}
      <div className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setStageFilter("all")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              stageFilter === "all"
                ? "bg-gray-900 text-white"
                : "bg-gray-100 text-gray-700 hover:bg-gray-200"
            }`}
          >
            All ({stageCounts.all ?? 0})
          </button>
          {STAGES.map((stage) => (
            <button
              key={stage.key}
              type="button"
              onClick={() => setStageFilter(stage.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                stageFilter === stage.key
                  ? "bg-gray-900 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {stage.label} ({stageCounts[stage.key] ?? 0})
            </button>
          ))}
        </div>

        {!lockedWebsiteId ? (
          <select
            aria-label="Filter publishing queue by website"
            value={websiteFilter}
            onChange={(e) => setWebsiteFilter(e.target.value)}
            className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-gray-700 focus:border-gray-900 focus:outline-none"
          >
            <option value="all">All Websites</option>
            {websites.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {/* Pipeline Table */}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3">Article</th>
                {!lockedWebsiteId ? <th className="px-4 py-3">Website</th> : null}
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Updated / Scheduled</th>
                <th className="px-4 py-3 text-right">Workflow Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white">
              {filteredArticles.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-sm text-gray-500">
                    No articles in this workflow stage.
                  </td>
                </tr>
              ) : (
                filteredArticles.map((article) => {
                  const site = websites.find((w) => w.id === article.website_id);
                  const canApprove = canApproveWebsite(article.website_id);
                  const isBusy = busyId === article.id;
                  const latestApproval = approvals.find((ap) => ap.article_id === article.id);

                  return (
                    <tr key={article.id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-3.5">
                        <Link
                          href={
                            site
                              ? `${getWebsiteDashboardPath(site)}/articles/${article.id}`
                              : `/articles/${article.id}`
                          }
                          className="font-medium text-gray-900 hover:underline"
                        >
                          {article.title}
                        </Link>
                        {latestApproval?.comments ? (
                          <p className="mt-1 text-xs text-gray-500">
                            Reviewer note: {latestApproval.comments}
                          </p>
                        ) : null}
                      </td>
                      {!lockedWebsiteId ? (
                        <td className="whitespace-nowrap px-4 py-3.5 text-gray-700">
                          {site ? site.name : "—"}
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <ArticleStatusBadge status={article.status} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-gray-600">
                        {article.status === "scheduled" && article.scheduled_at
                          ? `Scheduled: ${formatDateTime(article.scheduled_at)}`
                          : formatDateTime(article.updated_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {article.status === "draft" ||
                          article.status === "changes_requested" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void runTransition(article, "pending_review")}
                              className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                              <Send className="h-3 w-3" />
                              <span>Submit for Approval</span>
                            </button>
                          ) : null}

                          {canApprove && article.status === "pending_review" ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setReviewTarget({ article, decision: "approved" })
                                }
                                className="inline-flex items-center gap-1 rounded bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                              >
                                <ThumbsUp className="h-3 w-3" />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setReviewTarget({
                                    article,
                                    decision: "changes_requested",
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-800 hover:bg-orange-100 disabled:opacity-50"
                              >
                                <MessageSquareWarning className="h-3 w-3" />
                                <span>Changes</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  setReviewTarget({ article, decision: "rejected" })
                                }
                                className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                <XCircle className="h-3 w-3" />
                                <span>Reject</span>
                              </button>
                            </>
                          ) : null}

                          {article.status !== "published" ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  setScheduleTarget(article);
                                  setScheduleInput(
                                    toDateTimeLocalValue(
                                      article.scheduled_at ||
                                        new Date(Date.now() + 3600 * 1000).toISOString()
                                    )
                                  );
                                }}
                                className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                              >
                                <Clock className="h-3 w-3" />
                                <span>Schedule</span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void runTransition(article, "published")}
                                className="inline-flex items-center gap-1 rounded bg-gray-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                <span>Publish</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void runTransition(article, "draft")}
                              className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                              <Undo2 className="h-3 w-3" />
                              <span>Unpublish</span>
                            </button>
                          )}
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

      {/* Publishing Logs */}
      <section className="rounded-lg border border-gray-200 bg-white p-5 space-y-3">
        <h3 className="text-sm font-semibold text-gray-900">Recent Publishing Activity Logs</h3>
        {scopedLogs.length === 0 ? (
          <p className="text-xs text-gray-500">No publishing activity logged yet.</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {scopedLogs.map((log) => {
              const art = articles.find((a) => a.id === log.article_id);
              const site = websites.find((w) => w.id === log.website_id);
              return (
                <div
                  key={log.id}
                  className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <span className="font-medium uppercase text-gray-900">{log.action}</span>
                    {" · "}
                    <span className="text-gray-700">{art?.title || log.article_id}</span>
                    {site ? <span className="text-gray-500"> ({site.name})</span> : null}
                  </div>
                  <span className="text-gray-500">{formatDateTime(log.attempted_at)}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Schedule Modal */}
      {scheduleTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleScheduleSubmit(e)}
            className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-lg space-y-4"
          >
            <h3 className="text-base font-semibold text-gray-900">Schedule Publication</h3>
            <p className="text-xs text-gray-500">{scheduleTarget.title}</p>
            <div>
              <label className="block text-xs font-medium text-gray-700">
                Publish Date &amp; Time
              </label>
              <input
                type="datetime-local"
                required
                value={scheduleInput}
                onChange={(e) => setScheduleInput(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setScheduleTarget(null)}
                className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800"
              >
                Confirm Schedule
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Review Decision Modal */}
      {reviewTarget ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleReviewSubmit(e)}
            className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-lg space-y-4"
          >
            <h3 className="text-base font-semibold text-gray-900 capitalize">
              {reviewTarget.decision.replace("_", " ")} Article
            </h3>
            <p className="text-xs text-gray-500">{reviewTarget.article.title}</p>
            <div>
              <label className="block text-xs font-medium text-gray-700">
                Editorial Comment (optional)
              </label>
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Notes for the editorial team..."
                className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-gray-900 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800"
              >
                Submit Decision
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
