"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, ImagePlus, Pencil, Search, Trash2, X } from "lucide-react";
import { useCms } from "@/lib/cms-store";
import { MediaAsset } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";

interface MediaLibraryPanelProps {
  lockedWebsiteId?: string;
  onSelectAsset?: (asset: MediaAsset) => void;
}

export function MediaLibraryPanel({
  lockedWebsiteId,
  onSelectAsset,
}: MediaLibraryPanelProps) {
  const {
    websites,
    mediaAssets,
    loading,
    uploadMediaAsset,
    updateMediaAsset,
    deleteMediaAsset,
  } = useCms();
  const toast = useToast();

  const [websiteFilter, setWebsiteFilter] = useState<string>(
    lockedWebsiteId || "all"
  );
  const [uploadWebsiteId, setUploadWebsiteId] = useState<string>(
    lockedWebsiteId || websites[0]?.id || ""
  );
  const [altInput, setAltInput] = useState("");
  const [query, setQuery] = useState("");
  const [uploading, setUploading] = useState(false);

  const [editingAsset, setEditingAsset] = useState<MediaAsset | null>(null);
  const [editAlt, setEditAlt] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<MediaAsset | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const effectiveWebsiteFilter = lockedWebsiteId || websiteFilter;
  const effectiveUploadWebsiteId = lockedWebsiteId || uploadWebsiteId || websites[0]?.id || "";

  const filteredMedia = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mediaAssets.filter((item) => {
      if (effectiveWebsiteFilter !== "all" && item.website_id !== effectiveWebsiteFilter) {
        return false;
      }
      if (q) {
        const matchName = item.file_name.toLowerCase().includes(q);
        const matchAlt = (item.alt_text || "").toLowerCase().includes(q);
        if (!matchName && !matchAlt) return false;
      }
      return true;
    });
  }, [effectiveWebsiteFilter, mediaAssets, query]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file (PNG, JPG, WebP, GIF, AVIF).");
      return;
    }
    if (!effectiveUploadWebsiteId) {
      toast.error("Please select a website before uploading.");
      return;
    }

    setUploading(true);
    try {
      await uploadMediaAsset(file, effectiveUploadWebsiteId, altInput);
      setAltInput("");
      toast.success(`Uploaded "${file.name}" to Supabase Storage.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload image.");
    } finally {
      setUploading(false);
    }
  };

  const openEdit = (asset: MediaAsset) => {
    setEditingAsset(asset);
    setEditAlt(asset.alt_text || "");
    setEditCaption(asset.caption || "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAsset) return;
    setSavingEdit(true);
    try {
      await updateMediaAsset(editingAsset.id, {
        alt_text: editAlt.trim() || null,
        caption: editCaption.trim() || null,
      });
      toast.success("Media alt text updated.");
      setEditingAsset(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update media asset.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteMediaAsset(deleteTarget);
      toast.success(`Deleted "${deleteTarget.file_name}".`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete media asset.");
    } finally {
      setDeleting(false);
    }
  };

  const handleCopy = async (asset: MediaAsset) => {
    try {
      await navigator.clipboard.writeText(asset.public_url);
      setCopiedId(asset.id);
      toast.success("Image URL copied.");
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error("Could not copy URL.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Upload Box */}
      <div className="rounded-lg border border-gray-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">Upload Image to Storage</h2>
            <p className="text-xs text-gray-500">
              Stored in Supabase Storage bucket <code>article-images</code> scoped per website.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {!lockedWebsiteId ? (
            <div>
              <label htmlFor="media-upload-site" className="block text-xs font-medium text-gray-700">
                Target Website
              </label>
              <select
                id="media-upload-site"
                value={effectiveUploadWebsiteId}
                onChange={(e) => setUploadWebsiteId(e.target.value)}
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

          <div className={lockedWebsiteId ? "sm:col-span-2" : ""}>
            <label htmlFor="media-alt-input" className="block text-xs font-medium text-gray-700">
              Alt Text (optional)
            </label>
            <input
              id="media-alt-input"
              type="text"
              value={altInput}
              onChange={(e) => setAltInput(e.target.value)}
              placeholder="Descriptive accessibility & SEO alt text"
              className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>

          <div className="flex items-end">
            <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800">
              <ImagePlus className="h-4 w-4" />
              <span>{uploading ? "Uploading..." : "Choose & Upload Image"}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                disabled={uploading}
                onChange={(e) => void handleUpload(e)}
                className="sr-only"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-white p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search media by filename or alt text..."
            className="w-full rounded-md border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
          />
        </div>
        {!lockedWebsiteId ? (
          <select
            aria-label="Filter media by website"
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
        ) : null}
      </div>

      {/* Grid */}
      {loading && filteredMedia.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
          Loading media library...
        </div>
      ) : filteredMedia.length === 0 ? (
        <div className="rounded-lg border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">
          No media assets uploaded for this scope yet. Upload an image above to populate the library.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredMedia.map((asset) => {
            const site = websites.find((w) => w.id === asset.website_id);
            return (
              <div
                key={asset.id}
                className="flex flex-col overflow-hidden rounded-lg border border-gray-200 bg-white"
              >
                <div className="relative aspect-video bg-gray-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={asset.public_url}
                    alt={asset.alt_text || asset.file_name}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                  <div className="space-y-1">
                    <p className="truncate text-sm font-medium text-gray-900" title={asset.file_name}>
                      {asset.file_name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {site ? site.name : "Unknown site"} · {formatDate(asset.created_at)}
                    </p>
                    <p className="line-clamp-2 text-xs text-gray-600">
                      <span className="font-medium text-gray-700">Alt:</span>{" "}
                      {asset.alt_text || <span className="italic text-gray-400">No alt text set</span>}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
                    {onSelectAsset ? (
                      <button
                        type="button"
                        onClick={() => onSelectAsset(asset)}
                        className="rounded-md bg-gray-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-gray-800"
                      >
                        Select Image
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleCopy(asset)}
                        className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                      >
                        {copiedId === asset.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedId === asset.id ? "Copied" : "Copy URL"}</span>
                      </button>
                    )}

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(asset)}
                        className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                        title="Edit alt text & caption"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(asset)}
                        className="rounded-md p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                        title="Delete image"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Alt Text Modal */}
      {editingAsset ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-lg space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-gray-900">Edit Media Metadata</h3>
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="rounded-md p-1 text-gray-400 hover:bg-gray-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="truncate text-xs text-gray-500">{editingAsset.file_name}</p>
            <div>
              <label className="block text-xs font-medium text-gray-700">Alt Text</label>
              <input
                type="text"
                value={editAlt}
                onChange={(e) => setEditAlt(e.target.value)}
                placeholder="Describe the image for accessibility & SEO"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-700">Caption</label>
              <input
                type="text"
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
                placeholder="Optional image credit or caption"
                className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingAsset(null)}
                className="rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
              >
                {savingEdit ? "Saving..." : "Save Metadata"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Media Image"
        description={`Permanently delete "${deleteTarget?.file_name}" from Supabase Storage? Any article referencing its URL will lose the image.`}
        confirmLabel="Delete Image"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
