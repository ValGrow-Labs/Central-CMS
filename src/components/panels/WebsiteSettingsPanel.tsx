"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, Globe, ImagePlus, Save } from "lucide-react";
import { useCms } from "@/lib/cms-store";
import { WebsiteSettingsPayload } from "@/lib/types";
import { WebsiteStatusBadge } from "@/components/StatusBadge";
import { useToast } from "@/components/ToastProvider";

interface WebsiteSettingsPanelProps {
  websiteId: string;
}

export function WebsiteSettingsPanel({ websiteId }: WebsiteSettingsPanelProps) {
  const {
    websites,
    getDomainsByWebsite,
    getSettingsByWebsite,
    updateWebsiteDetails,
    updateWebsiteSettings,
    uploadMediaAsset,
  } = useCms();
  const toast = useToast();

  const website = websites.find((w) => w.id === websiteId);
  const domains = getDomainsByWebsite(websiteId);

  const [name, setName] = useState("");
  const [primaryDomain, setPrimaryDomain] = useState("");
  const [description, setDescription] = useState("");
  const [logoUrl, setLogoUrl] = useState("");
  const [isActive, setIsActive] = useState(true);

  const [tagline, setTagline] = useState("");
  const [defaultAuthor, setDefaultAuthor] = useState("");
  const [language, setLanguage] = useState("en");
  const [timezone, setTimezone] = useState("Asia/Dubai");
  const [contactEmail, setContactEmail] = useState("");
  const [twitterHandle, setTwitterHandle] = useState("");

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!website) return;
    const saved = getSettingsByWebsite(website.id);
    setName(website.name);
    setPrimaryDomain(website.primary_domain);
    setDescription(website.description || "");
    setLogoUrl(website.logo_url || "");
    setIsActive(website.is_active);

    setTagline(saved.tagline || "");
    setDefaultAuthor(saved.default_author || "Editorial Desk");
    setLanguage(saved.language || "en");
    setTimezone(saved.timezone || "Asia/Dubai");
    setContactEmail(saved.contact_email || "");
    setTwitterHandle(saved.twitter_handle || "");
  }, [getSettingsByWebsite, website]);

  if (!website) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-8 text-sm text-gray-500">
        Website not found.
      </div>
    );
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingLogo(true);
    try {
      const asset = await uploadMediaAsset(file, website.id, `${website.name} logo`);
      setLogoUrl(asset.public_url);
      toast.success("Logo uploaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload logo.");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !primaryDomain.trim()) {
      toast.error("Website name and primary domain are required.");
      return;
    }
    setSaving(true);
    try {
      await updateWebsiteDetails(website.id, {
        name: name.trim(),
        primary_domain: primaryDomain.trim().toLowerCase(),
        description: description.trim() || null,
        logo_url: logoUrl.trim() || null,
        is_active: isActive,
      });

      const currentSettings = getSettingsByWebsite(website.id);
      const nextSettings: WebsiteSettingsPayload = {
        ...currentSettings,
        tagline: tagline.trim(),
        default_author: defaultAuthor.trim() || "Editorial Desk",
        language: language.trim() || "en",
        timezone: timezone.trim() || "Asia/Dubai",
        contact_email: contactEmail.trim(),
        twitter_handle: twitterHandle.trim(),
      };
      await updateWebsiteSettings(website.id, nextSettings);
      toast.success(`Saved settings for ${name.trim()}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save website settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      <section className="rounded-lg border border-gray-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-2 border-b border-gray-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-100 text-gray-700 overflow-hidden">
              {logoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={logoUrl} alt={name} className="h-full w-full object-cover" />
              ) : (
                <Globe className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-semibold text-gray-900">{website.name}</h2>
              <p className="text-xs text-gray-500">
                Slug: <code>{website.slug}</code> · ID: <code>{website.id}</code>
              </p>
            </div>
          </div>
          <WebsiteStatusBadge active={isActive} />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-gray-700">Website Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700">Primary Domain / URL</label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                type="text"
                required
                value={primaryDomain}
                onChange={(e) => setPrimaryDomain(e.target.value)}
                className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
              <a
                href={`https://${primaryDomain}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-md border border-gray-200 p-2 text-gray-500 hover:bg-gray-50 hover:text-gray-900"
                title="Open site"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-gray-700">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700">Logo URL</label>
            <input
              type="url"
              value={logoUrl}
              onChange={(e) => setLogoUrl(e.target.value)}
              placeholder="https://..."
              className="mt-1.5 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>

          <div className="flex items-end">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-gray-300 bg-white px-3.5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
              <ImagePlus className="h-4 w-4" />
              <span>{uploadingLogo ? "Uploading..." : "Upload Logo"}</span>
              <input
                type="file"
                accept="image/*"
                disabled={uploadingLogo}
                onChange={(e) => void handleLogoUpload(e)}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded border-gray-300 text-gray-900"
          />
          <span>Website is active and serving published content via public API</span>
        </label>
      </section>

      <section className="rounded-lg border border-gray-200 bg-white p-6 space-y-4">
        <h3 className="text-sm font-semibold text-gray-900">
          Publication Configuration (<code>website_settings</code>)
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-gray-700">Editorial Tagline</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Independent technology journalism"
              className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700">Default Author</label>
            <input
              type="text"
              value={defaultAuthor}
              onChange={(e) => setDefaultAuthor(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700">Language</label>
            <input
              type="text"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder="en"
              className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700">Timezone</label>
            <input
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              placeholder="Asia/Dubai"
              className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700">Editorial Contact Email</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder={`editorial@${primaryDomain}`}
              className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-700">Twitter / X Handle</label>
            <input
              type="text"
              value={twitterHandle}
              onChange={(e) => setTwitterHandle(e.target.value)}
              placeholder="@publication"
              className="mt-1.5 w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
            />
          </div>
        </div>

        {domains.length > 0 ? (
          <div className="border-t border-gray-100 pt-4">
            <p className="text-xs font-medium text-gray-700">Registered Domains</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {domains.map((d) => (
                <span
                  key={d.id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs text-gray-700"
                >
                  {d.domain}
                  {d.is_primary ? (
                    <span className="rounded bg-gray-900 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      Primary
                    </span>
                  ) : null}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex justify-end border-t border-gray-100 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Saving..." : "Save Website Settings"}</span>
          </button>
        </div>
      </section>
    </form>
  );
}
