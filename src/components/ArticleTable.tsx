"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe2,
  Pencil,
  Send,
  Trash2,
  Undo2,
} from "lucide-react";
import { Article } from "@/lib/types";
import { useCms } from "@/lib/cms-store";
import { formatDate, formatDateTime, getWebsiteDashboardPath } from "@/lib/utils";
import { ArticleStatusBadge } from "./StatusBadge";

interface ArticleTableProps {
  articles: Article[];
  loading?: boolean;
  emptyMessage?: string;
  hideWebsiteColumn?: boolean;
  pageSize?: number;
  editBasePath?: string;
  createHref?: string;
  onDelete?: (article: Article) => void;
  onTogglePublish?: (article: Article) => void;
}

export function ArticleTable({
  articles,
  loading = false,
  emptyMessage = "No articles found.",
  hideWebsiteColumn = false,
  pageSize = 10,
  editBasePath,
  createHref = "/articles/new",
  onDelete,
  onTogglePublish,
}: ArticleTableProps) {
  const { getWebsiteById, getCategoryById } = useCms();
  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(articles.length / pageSize));
  const safePage = Math.min(page, totalPages);

  const pagedArticles = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return articles.slice(start, start + pageSize);
  }, [articles, pageSize, safePage]);

  if (loading && articles.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
        Loading articles...
      </div>
    );
  }

  if (articles.length === 0) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-10 text-center">
        <p className="text-sm text-gray-500">{emptyMessage}</p>
        <Link
          href={createHref}
          className="mt-4 inline-flex items-center rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          Create article
        </Link>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
          <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-4 py-3">Article</th>
              {!hideWebsiteColumn ? <th className="px-4 py-3">Website</th> : null}
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Author</th>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {pagedArticles.map((article) => {
              const website = getWebsiteById(article.website_id);
              const category = article.category_id
                ? getCategoryById(article.category_id)
                : undefined;
              const editHref = editBasePath
                ? `${editBasePath}/${article.id}`
                : `/articles/${article.id}`;

              return (
                <tr key={article.id} className="hover:bg-gray-50/70">
                  <td className="px-4 py-3.5">
                    <Link
                      href={editHref}
                      className="font-medium text-gray-900 hover:underline"
                    >
                      {article.title}
                    </Link>
                    <p className="mt-0.5 font-mono text-xs text-gray-500">
                      /{article.slug}
                    </p>
                  </td>
                  {!hideWebsiteColumn ? (
                    <td className="whitespace-nowrap px-4 py-3.5 text-gray-700">
                      {website ? (
                        <Link
                          href={getWebsiteDashboardPath(website)}
                          className="inline-flex items-center gap-1.5 text-gray-700 hover:text-gray-900 hover:underline"
                        >
                          <Globe2 className="h-3.5 w-3.5 text-gray-400" />
                          <span>{website.name}</span>
                        </Link>
                      ) : (
                        "Unassigned"
                      )}
                    </td>
                  ) : null}
                  <td className="whitespace-nowrap px-4 py-3.5 text-gray-600">
                    {category ? category.name : "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-gray-600">
                    {article.author || "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-gray-600">
                    {article.status === "scheduled" && article.scheduled_at ? (
                      <span className="inline-flex items-center gap-1 text-xs text-indigo-700">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDateTime(article.scheduled_at)}
                      </span>
                    ) : (
                      formatDate(article.published_at || article.updated_at)
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <ArticleStatusBadge status={article.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      {onTogglePublish ? (
                        <button
                          type="button"
                          onClick={() => onTogglePublish(article)}
                          className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                          title={
                            article.status === "published"
                              ? "Unpublish to draft"
                              : "Publish article"
                          }
                        >
                          {article.status === "published" ? (
                            <Undo2 className="h-4 w-4" />
                          ) : (
                            <Send className="h-4 w-4" />
                          )}
                        </button>
                      ) : null}
                      <Link
                        href={editHref}
                        className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                        title="Edit article"
                      >
                        <Pencil className="h-4 w-4" />
                      </Link>
                      {onDelete ? (
                        <button
                          type="button"
                          onClick={() => onDelete(article)}
                          className="rounded-md p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                          title="Delete article"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {articles.length > pageSize ? (
        <div className="flex flex-col items-center justify-between gap-2 border-t border-gray-200 bg-gray-50/70 px-4 py-3 text-xs text-gray-600 sm:flex-row">
          <span>
            Showing {(safePage - 1) * pageSize + 1}–
            {Math.min(safePage * pageSize, articles.length)} of {articles.length} articles
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2.5 py-1 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <span className="px-2 font-medium text-gray-700">
              Page {safePage} of {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2.5 py-1 font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
