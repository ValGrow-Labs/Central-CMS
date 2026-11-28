"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import { useCms } from "@/lib/cms-store";
import { Category, WebsiteTag } from "@/lib/types";
import { slugify } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";

interface CategoriesTagsPanelProps {
  lockedWebsiteId?: string;
}

export function CategoriesTagsPanel({ lockedWebsiteId }: CategoriesTagsPanelProps) {
  const {
    websites,
    categories,
    tags,
    articles,
    loading,
    addCategory,
    updateCategory,
    deleteCategory,
    addTag,
    updateTag,
    deleteTag,
    getTagIdsForArticle,
  } = useCms();
  const toast = useToast();

  const [websiteFilter, setWebsiteFilter] = useState<string>(
    lockedWebsiteId || "all"
  );
  const effectiveFilter = lockedWebsiteId || websiteFilter;

  // Add Category State
  const [catWebsiteId, setCatWebsiteId] = useState<string>(
    lockedWebsiteId || websites[0]?.id || ""
  );
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catSlugTouched, setCatSlugTouched] = useState(false);
  const [catDesc, setCatDesc] = useState("");
  const [submittingCat, setSubmittingCat] = useState(false);

  // Edit Category State
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [editCatSlug, setEditCatSlug] = useState("");
  const [editCatDesc, setEditCatDesc] = useState("");
  const [editCatActive, setEditCatActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);

  // Add Tag State
  const [tagWebsiteId, setTagWebsiteId] = useState<string>(
    lockedWebsiteId || websites[0]?.id || ""
  );
  const [tagName, setTagName] = useState("");
  const [tagSlug, setTagSlug] = useState("");
  const [tagSlugTouched, setTagSlugTouched] = useState(false);
  const [submittingTag, setSubmittingTag] = useState(false);

  // Edit Tag State
  const [editingTag, setEditingTag] = useState<WebsiteTag | null>(null);
  const [editTagName, setEditTagName] = useState("");
  const [editTagSlug, setEditTagSlug] = useState("");
  const [editTagActive, setEditTagActive] = useState(true);
  const [savingTag, setSavingTag] = useState(false);

  // Confirm Dialogs
  const [deleteCatTarget, setDeleteCatTarget] = useState<{
    cat: Category;
    count: number;
  } | null>(null);
  const [deleteTagTarget, setDeleteTagTarget] = useState<WebsiteTag | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (lockedWebsiteId) {
      setCatWebsiteId(lockedWebsiteId);
      setTagWebsiteId(lockedWebsiteId);
    } else if (websites.length > 0) {
      if (!catWebsiteId) setCatWebsiteId(websites[0].id);
      if (!tagWebsiteId) setTagWebsiteId(websites[0].id);
    }
  }, [catWebsiteId, lockedWebsiteId, tagWebsiteId, websites]);

  const filteredCategories = useMemo(() => {
    if (effectiveFilter === "all") return categories;
    return categories.filter((c) => c.website_id === effectiveFilter);
  }, [categories, effectiveFilter]);

  const filteredTags = useMemo(() => {
    if (effectiveFilter === "all") return tags;
    return tags.filter((t) => t.website_id === effectiveFilter);
  }, [tags, effectiveFilter]);

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetWebsiteId = lockedWebsiteId || catWebsiteId || websites[0]?.id;
    const trimmedName = catName.trim();
    const trimmedSlug = slugify(catSlug || trimmedName);
    if (!targetWebsiteId || !trimmedName || !trimmedSlug) {
      toast.error("Website, category name, and slug are required.");
      return;
    }
    if (
      categories.some(
        (c) => c.website_id === targetWebsiteId && c.slug === trimmedSlug
      )
    ) {
      toast.error("A category with that slug already exists for this website.");
      return;
    }

    setSubmittingCat(true);
    try {
      await addCategory(targetWebsiteId, trimmedName, trimmedSlug, catDesc);
      setCatName("");
      setCatSlug("");
      setCatDesc("");
      setCatSlugTouched(false);
      toast.success(`Category "${trimmedName}" added.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create category.");
    } finally {
      setSubmittingCat(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCat) return;
    const finalSlug = slugify(editCatSlug || editCatName);
    if (!editCatName.trim() || !finalSlug) {
      toast.error("Category name and slug are required.");
      return;
    }
    setSavingCat(true);
    try {
      await updateCategory(editingCat.id, {
        name: editCatName.trim(),
        slug: finalSlug,
        description: editCatDesc.trim() || null,
        is_active: editCatActive,
      });
      toast.success("Category updated.");
      setEditingCat(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update category.");
    } finally {
      setSavingCat(false);
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetWebsiteId = lockedWebsiteId || tagWebsiteId || websites[0]?.id;
    const trimmedName = tagName.trim();
    const trimmedSlug = slugify(tagSlug || trimmedName);
    if (!targetWebsiteId || !trimmedName || !trimmedSlug) {
      toast.error("Website, tag name, and slug are required.");
      return;
    }
    if (tags.some((t) => t.website_id === targetWebsiteId && t.slug === trimmedSlug)) {
      toast.error("A tag with that slug already exists for this website.");
      return;
    }

    setSubmittingTag(true);
    try {
      await addTag(targetWebsiteId, trimmedName, trimmedSlug);
      setTagName("");
      setTagSlug("");
      setTagSlugTouched(false);
      toast.success(`Tag "${trimmedName}" added.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create tag.");
    } finally {
      setSubmittingTag(false);
    }
  };

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTag) return;
    const finalSlug = slugify(editTagSlug || editTagName);
    if (!editTagName.trim() || !finalSlug) {
      toast.error("Tag name and slug are required.");
      return;
    }
    setSavingTag(true);
    try {
      await updateTag(editingTag.id, {
        name: editTagName.trim(),
        slug: finalSlug,
        is_active: editTagActive,
      });
      toast.success("Tag updated.");
      setEditingTag(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update tag.");
    } finally {
      setSavingTag(false);
    }
  };

  const handleConfirmDeleteCat = async () => {
    if (!deleteCatTarget) return;
    setDeleting(true);
    try {
      await deleteCategory(deleteCatTarget.cat.id);
      toast.success(`Category "${deleteCatTarget.cat.name}" deleted.`);
      setDeleteCatTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete category.");
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteTag = async () => {
    if (!deleteTagTarget) return;
    setDeleting(true);
    try {
      await deleteTag(deleteTagTarget.id);
      toast.success(`Tag "${deleteTagTarget.name}" deleted.`);
      setDeleteTagTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete tag.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-8">
      {!lockedWebsiteId ? (
        <div className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-gray-900">Filter by Website</p>
            <p className="text-xs text-gray-500">
              Categories and tags are isolated per website.
            </p>
          </div>
          <select
            aria-label="Filter taxonomy by website"
            value={websiteFilter}
            onChange={(e) => setWebsiteFilter(e.target.value)}
            className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 focus:border-gray-900 focus:outline-none"
          >
            <option value="all">All Websites</option>
            {websites.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {/* Categories Section */}
      <section className="space-y-4">
        <form
          onSubmit={(e) => void handleCreateCategory(e)}
          className="rounded-lg border border-gray-200 bg-white p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-gray-900">Add Category</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {!lockedWebsiteId ? (
              <div>
                <label className="block text-xs font-medium text-gray-700">Website</label>
                <select
                  value={catWebsiteId}
                  onChange={(e) => setCatWebsiteId(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                >
                  {websites.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <label className="block text-xs font-medium text-gray-700">Category Name</label>
              <input
                type="text"
                value={catName}
                onChange={(e) => {
                  setCatName(e.target.value);
                  if (!catSlugTouched) setCatSlug(slugify(e.target.value));
                }}
                placeholder="e.g. Funding & VC"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Slug</label>
              <input
                type="text"
                value={catSlug}
                onChange={(e) => {
                  setCatSlugTouched(true);
                  setCatSlug(e.target.value);
                }}
                placeholder="funding-vc"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
            <div className={lockedWebsiteId ? "" : "sm:col-span-3"}>
              <label className="block text-xs font-medium text-gray-700">
                Description (optional)
              </label>
              <input
                type="text"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                placeholder="Short category description"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submittingCat || websites.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{submittingCat ? "Adding..." : "Add Category"}</span>
            </button>
          </div>
        </form>

        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <div className="border-b border-gray-200 bg-gray-50 px-4 py-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900">
              Categories ({filteredCategories.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Slug</th>
                  {!lockedWebsiteId ? <th className="px-4 py-3">Website</th> : null}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Articles</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {loading && filteredCategories.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-500">
                      Loading categories...
                    </td>
                  </tr>
                ) : filteredCategories.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-500">
                      No categories found for this website.
                    </td>
                  </tr>
                ) : (
                  filteredCategories.map((cat) => {
                    const site = websites.find((w) => w.id === cat.website_id);
                    const count = articles.filter((a) => a.category_id === cat.id).length;
                    return (
                      <tr key={cat.id} className="hover:bg-gray-50/70">
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-900">{cat.name}</p>
                          {cat.description ? (
                            <p className="text-xs text-gray-500">{cat.description}</p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-gray-600">{cat.slug}</td>
                        {!lockedWebsiteId ? (
                          <td className="px-4 py-3 text-gray-700">{site ? site.name : "—"}</td>
                        ) : null}
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${
                              cat.is_active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {cat.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{count}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCat(cat);
                                setEditCatName(cat.name);
                                setEditCatSlug(cat.slug);
                                setEditCatDesc(cat.description || "");
                                setEditCatActive(cat.is_active);
                              }}
                              className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                              title="Edit category"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteCatTarget({ cat, count })}
                              className="rounded-md p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                              title="Delete category"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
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
      </section>

      {/* Tags Section */}
      <section className="space-y-4">
        <form
          onSubmit={(e) => void handleCreateTag(e)}
          className="rounded-lg border border-gray-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-gray-500" />
            <h2 className="text-sm font-semibold text-gray-900">Add Tag</h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {!lockedWebsiteId ? (
              <div>
                <label className="block text-xs font-medium text-gray-700">Website</label>
                <select
                  value={tagWebsiteId}
                  onChange={(e) => setTagWebsiteId(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
                >
                  {websites.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <label className="block text-xs font-medium text-gray-700">Tag Name</label>
              <input
                type="text"
                value={tagName}
                onChange={(e) => {
                  setTagName(e.target.value);
                  if (!tagSlugTouched) setTagSlug(slugify(e.target.value));
                }}
                placeholder="e.g. Generative AI"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Slug</label>
              <input
                type="text"
                value={tagSlug}
                onChange={(e) => {
                  setTagSlugTouched(true);
                  setTagSlug(e.target.value);
                }}
                placeholder="generative-ai"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 font-mono text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submittingTag || websites.length === 0}
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>{submittingTag ? "Adding..." : "Add Tag"}</span>
            </button>
          </div>
        </form>

        <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
          <div className="border-b border-gray-200 bg-gray-50 px-4 py-3">
            <h3 className="text-sm font-semibold text-gray-900">
              Tags ({filteredTags.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
              <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Tag</th>
                  <th className="px-4 py-3">Slug</th>
                  {!lockedWebsiteId ? <th className="px-4 py-3">Website</th> : null}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Articles</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {filteredTags.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-gray-500">
                      No tags created yet for this scope.
                    </td>
                  </tr>
                ) : (
                  filteredTags.map((tag) => {
                    const site = websites.find((w) => w.id === tag.website_id);
                    const count = articles.filter((a) =>
                      getTagIdsForArticle(a.id).includes(tag.id)
                    ).length;
                    return (
                      <tr key={tag.id} className="hover:bg-gray-50/70">
                        <td className="px-4 py-3 font-medium text-gray-900">{tag.name}</td>
                        <td className="px-4 py-3 font-mono text-xs text-gray-600">{tag.slug}</td>
                        {!lockedWebsiteId ? (
                          <td className="px-4 py-3 text-gray-700">{site ? site.name : "—"}</td>
                        ) : null}
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded px-2 py-0.5 text-xs font-medium ${
                              tag.is_active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-gray-100 text-gray-600"
                            }`}
                          >
                            {tag.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-700">{count}</td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTag(tag);
                                setEditTagName(tag.name);
                                setEditTagSlug(tag.slug);
                                setEditTagActive(tag.is_active);
                              }}
                              className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                              title="Edit tag"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTagTarget(tag)}
                              className="rounded-md p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                              title="Delete tag"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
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
      </section>

      {/* Edit Category Modal */}
      {editingCat ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveCategory(e)}
            className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-lg space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">Edit Category</h3>
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Name</label>
              <input
                type="text"
                required
                value={editCatName}
                onChange={(e) => setEditCatName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Slug</label>
              <input
                type="text"
                required
                value={editCatSlug}
                onChange={(e) => setEditCatSlug(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Description</label>
              <input
                type="text"
                value={editCatDesc}
                onChange={(e) => setEditCatDesc(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={editCatActive}
                onChange={(e) => setEditCatActive(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-gray-900"
              />
              <span>Active (visible in public API)</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCat(null)}
                className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCat}
                className="rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
              >
                {savingCat ? "Saving..." : "Save Category"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Edit Tag Modal */}
      {editingTag ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveTag(e)}
            className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-lg space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">Edit Tag</h3>
              <button
                type="button"
                onClick={() => setEditingTag(null)}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Name</label>
              <input
                type="text"
                required
                value={editTagName}
                onChange={(e) => setEditTagName(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Slug</label>
              <input
                type="text"
                required
                value={editTagSlug}
                onChange={(e) => setEditTagSlug(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={editTagActive}
                onChange={(e) => setEditTagActive(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-gray-900"
              />
              <span>Active (visible in public API)</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingTag(null)}
                className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTag}
                className="rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
              >
                {savingTag ? "Saving..." : "Save Tag"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteCatTarget)}
        title="Delete Category"
        description={
          deleteCatTarget && deleteCatTarget.count > 0
            ? `Category "${deleteCatTarget.cat.name}" is assigned to ${deleteCatTarget.count} article(s). Deleting it will unlink those articles from this category.`
            : `Permanently delete category "${deleteCatTarget?.cat.name}"?`
        }
        confirmLabel="Delete Category"
        busy={deleting}
        onCancel={() => setDeleteCatTarget(null)}
        onConfirm={() => void handleConfirmDeleteCat()}
      />

      <ConfirmDialog
        open={Boolean(deleteTagTarget)}
        title="Delete Tag"
        description={`Permanently delete tag "${deleteTagTarget?.name}"? It will be removed from any articles using it.`}
        confirmLabel="Delete Tag"
        busy={deleting}
        onCancel={() => setDeleteTagTarget(null)}
        onConfirm={() => void handleConfirmDeleteTag()}
      />
    </div>
  );
}
