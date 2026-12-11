"use client";

/**
 * Editorial Review: read-only overview of the review queue across the five websites.
 *
 * Shows, per article: website, status, provenance (backend draft or manual), the latest decision
 * and whether that approval is still usable, the seven-day expiry state, likely duplicates on the
 * same website, the full approval history and the article's sources.
 *
 * Read-only by design. Approve / reject / publish stay on the existing Publishing page and
 * article editor, so there is one write path. Every query runs with the signed-in user's
 * session (publishable key + RLS); no service-role key is used.
 */

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useCms } from "@/lib/cms-store";
import { createClient } from "@/lib/supabase/client";
import { ArticleStatusBadge } from "@/components/StatusBadge";
import { formatDateTime, cn } from "@/lib/utils";
import type { Article, ArticleStatus } from "@/lib/types";
import {
  approvalState,
  expiryState,
  likelyDuplicates,
  provenance,
  sortApprovals,
  type ApprovalLike,
} from "@/lib/review";

type ReviewArticle = Article & { expires_at?: string | null; generation_meta?: unknown };

interface SourceRow {
  id: string;
  source_url: string;
  source_title: string | null;
  publisher: string | null;
  is_primary: boolean;
}

const STATUS_FILTERS: Array<{ key: "all" | ArticleStatus; label: string }> = [
  { key: "pending_review", label: "Pending review" },
  { key: "changes_requested", label: "Changes requested" },
  { key: "approved", label: "Approved" },
  { key: "published", label: "Published" },
  { key: "rejected", label: "Rejected" },
  { key: "all", label: "All" },
];

function Pill({ tone, children }: { tone: "green" | "amber" | "red" | "gray" | "blue"; children: React.ReactNode }) {
  const tones = {
    green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    amber: "bg-amber-50 text-amber-800 ring-amber-200",
    red: "bg-red-50 text-red-700 ring-red-200",
    gray: "bg-gray-100 text-gray-600 ring-gray-200",
    blue: "bg-blue-50 text-blue-700 ring-blue-200",
  } as const;
  return (
    <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset", tones[tone])}>
      {children}
    </span>
  );
}

function ApprovalPill({ state }: { state: ReturnType<typeof approvalState> }) {
  switch (state.kind) {
    case "approved":
      return <Pill tone="green">Approved {formatDateTime(state.at)}</Pill>;
    case "approval_stale":
      return (
        <Pill tone="amber">
          Approval no longer valid (
          {state.reason === "edited_after_approval"
            ? "edited after approval"
            : state.reason === "older_than_7_days"
              ? "older than 7 days"
              : "other website"}
          )
        </Pill>
      );
    case "rejected":
      return <Pill tone="red">Rejected {formatDateTime(state.at)}</Pill>;
    case "changes_requested":
      return <Pill tone="amber">Changes requested</Pill>;
    default:
      return <Pill tone="gray">No decision</Pill>;
  }
}

function ExpiryPill({ state }: { state: ReturnType<typeof expiryState> }) {
  switch (state.kind) {
    case "live":
      return (
        <Pill tone="blue">
          Public, {state.hoursLeft}h left{state.computed ? " (computed)" : ""}
        </Pill>
      );
    case "expired":
      return <Pill tone="gray">Expired {formatDateTime(state.expiresAt)}</Pill>;
    case "not_yet_visible":
      return <Pill tone="amber">Not yet visible</Pill>;
    default:
      return <Pill tone="gray">Not public</Pill>;
  }
}

export default function ReviewPage() {
  const { articles, websites, approvals, loading, error, getWebsiteById } = useCms();
  const [websiteId, setWebsiteId] = useState<string>("all");
  const [status, setStatus] = useState<"all" | ArticleStatus>("pending_review");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [history, setHistory] = useState<ApprovalLike[]>([]);
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const rows = useMemo(
    () =>
      (articles as ReviewArticle[])
        .filter((a) => websiteId === "all" || a.website_id === websiteId)
        .filter((a) => status === "all" || a.status === status),
    [articles, websiteId, status]
  );

  const selected = useMemo(
    () => (articles as ReviewArticle[]).find((a) => a.id === selectedId) ?? null,
    [articles, selectedId]
  );

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setDetailError(null);
    const supabase = createClient();
    Promise.all([
      supabase
        .from("approvals")
        .select("id, article_id, reviewer_id, decision, comments, reviewed_at")
        .eq("article_id", selectedId)
        .order("reviewed_at", { ascending: false }),
      supabase
        .from("article_sources")
        .select("id, source_url, source_title, publisher, is_primary")
        .eq("article_id", selectedId)
        .order("is_primary", { ascending: false }),
    ]).then(([a, s]) => {
      if (cancelled) return;
      if (a.error || s.error) setDetailError((a.error ?? s.error)?.message ?? "Could not load details.");
      setHistory((a.data as ApprovalLike[] | null) ?? []);
      setSources((s.data as SourceRow[] | null) ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Editorial Review</h1>
        <p className="text-sm text-gray-500">
          Read-only overview of the review queue, approval validity, seven-day expiry and sources. Approve, reject and
          publish on the{" "}
          <Link href="/publishing" className="font-medium text-gray-900 underline">
            Publishing
          </Link>{" "}
          page.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Filter by website"
          value={websiteId}
          onChange={(e) => setWebsiteId(e.target.value)}
          className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm"
        >
          <option value="all">All websites</option>
          {websites.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap gap-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setStatus(f.key)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm",
                status === f.key ? "bg-gray-900 text-white" : "bg-white text-gray-700 ring-1 ring-gray-200"
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="rounded-md bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white lg:col-span-3">
          {loading ? (
            <p className="p-6 text-sm text-gray-500">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="p-6 text-sm text-gray-500">No articles match these filters.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {rows.map((a) => {
                const origin = provenance(a.generation_meta);
                const dupes = likelyDuplicates(a, articles as ReviewArticle[]);
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(a.id)}
                      className={cn("w-full space-y-1.5 px-4 py-3 text-left hover:bg-gray-50", selectedId === a.id && "bg-gray-50")}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-sm font-medium text-gray-900">{a.title}</span>
                        <ArticleStatusBadge status={a.status} />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                        <span>{getWebsiteById(a.website_id)?.name ?? "Unknown website"}</span>
                        <span>·</span>
                        <span>{origin.source === "backend" ? `AI draft${origin.model ? ` (${origin.model})` : ""}` : "Manual"}</span>
                        <ApprovalPill state={approvalState(a, approvals, now)} />
                        <ExpiryPill state={expiryState(a, now)} />
                        {dupes.length > 0 ? <Pill tone="red">{dupes.length} possible duplicate(s)</Pill> : null}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <aside className="space-y-4 rounded-lg border border-gray-200 bg-white p-4 lg:col-span-2">
          {!selected ? (
            <p className="text-sm text-gray-500">Select an article to see its approval history and sources.</p>
          ) : (
            <>
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-gray-900">{selected.title}</h2>
                <p className="text-xs text-gray-500">
                  {getWebsiteById(selected.website_id)?.name} · /{selected.slug} · updated {formatDateTime(selected.updated_at)}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link href={`/articles/${selected.id}`} className="rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white">
                    Open editor
                  </Link>
                  <Link href="/publishing" className="rounded-md px-3 py-1.5 text-xs font-medium text-gray-700 ring-1 ring-gray-200">
                    Approve / reject on Publishing
                  </Link>
                </div>
              </div>

              <div className="space-y-1 text-xs text-gray-600">
                <p>Published: {selected.published_at ? formatDateTime(selected.published_at) : "—"}</p>
                <p>
                  Expires: {(() => {
                    const e = expiryState(selected, now);
                    return e.kind === "live" || e.kind === "expired" ? formatDateTime(e.expiresAt) : "—";
                  })()}{" "}
                  (7 days from first publication; republishing does not extend it)
                </p>
              </div>

              {detailError ? <p className="rounded-md bg-red-50 p-2 text-xs text-red-700">{detailError}</p> : null}

              <div>
                <h3 className="mb-1 text-sm font-semibold text-gray-900">Approval history</h3>
                {history.length === 0 ? (
                  <p className="text-xs text-gray-500">No decisions recorded.</p>
                ) : (
                  <ol className="space-y-1.5">
                    {sortApprovals(history).map((h, i) => (
                      <li key={`${h.reviewed_at}-${i}`} className="text-xs text-gray-700">
                        <span className="font-medium capitalize">{h.decision.replace("_", " ")}</span> ·{" "}
                        {formatDateTime(h.reviewed_at)}
                        {h.comments ? <span className="block text-gray-500">“{h.comments}”</span> : null}
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div>
                <h3 className="mb-1 text-sm font-semibold text-gray-900">Sources</h3>
                {sources.length === 0 ? (
                  <p className="text-xs text-gray-500">No sources recorded.</p>
                ) : (
                  <ul className="space-y-1">
                    {sources.map((s) => (
                      <li key={s.id} className="break-all text-xs">
                        {/^https?:\/\//i.test(s.source_url) ? (
                          <a href={s.source_url} target="_blank" rel="noopener noreferrer nofollow" className="text-blue-700 underline">
                            {s.source_title || s.publisher || s.source_url}
                          </a>
                        ) : (
                          <span className="text-gray-700">{s.source_title || s.publisher || s.source_url}</span>
                        )}
                        {s.is_primary ? <span className="ml-1 text-gray-500">(primary)</span> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
