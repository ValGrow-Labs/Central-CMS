"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CheckSquare,
  ClipboardCheck,
  FileText,
  FolderTree,
  Globe,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShieldAlert,
  X,
} from "lucide-react";
import { useCms } from "@/lib/cms-store";
import { cn, getWebsiteDashboardPath } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/websites", label: "Websites", icon: Globe, exact: false },
  { href: "/articles", label: "Articles", icon: FileText, exact: false },
  { href: "/categories", label: "Categories", icon: FolderTree, exact: false },
  { href: "/media", label: "Media Library", icon: ImageIcon, exact: false },
  { href: "/publishing", label: "Publishing", icon: CheckSquare, exact: false },
  { href: "/review", label: "Editorial Review", icon: ClipboardCheck, exact: false },
  { href: "/settings", label: "Settings", icon: Settings, exact: false },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const {
    websites,
    userEmail,
    userId,
    profile,
    canManageAnyWebsite,
    loading,
    error,
    signOut,
  } = useCms();

  if (pathname.startsWith("/login") || pathname.startsWith("/auth")) {
    return <>{children}</>;
  }

  const isActive = (href: string, exact: boolean) => {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const navContent = (
    <div className="flex h-full flex-col border-r border-gray-200 bg-gray-50">
      <div className="flex h-16 items-center justify-between border-b border-gray-200 px-5">
        <Link
          href="/"
          className="flex items-center gap-2.5"
          onClick={() => setMobileOpen(false)}
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-gray-900 text-xs font-semibold text-white">
            CM
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight text-gray-900">Central CMS</p>
            <p className="text-[11px] leading-tight text-gray-500">5-Site Editorial Hub</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1.5 text-gray-500 hover:bg-gray-200 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav
        className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        aria-label="Sidebar Navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-white text-gray-900 shadow-sm ring-1 ring-gray-200"
                  : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
              )}
            >
              <Icon className={cn("h-4 w-4", active ? "text-gray-900" : "text-gray-500")} />
              <span>{item.label}</span>
            </Link>
          );
        })}

        {websites.length > 0 ? (
          <div className="pt-4">
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Publications
            </p>
            <div className="space-y-0.5">
              {websites.map((site) => {
                const siteHref = getWebsiteDashboardPath(site);
                const siteActive =
                  pathname === siteHref ||
                  pathname.startsWith(`${siteHref}/`) ||
                  pathname === `/dashboard/websites/${site.slug}` ||
                  pathname.startsWith(`/dashboard/websites/${site.slug}/`);
                return (
                  <Link
                    key={site.id}
                    href={siteHref}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center justify-between rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                      siteActive
                        ? "bg-white text-gray-900 shadow-sm ring-1 ring-gray-200"
                        : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                    )}
                  >
                    <span className="truncate">{site.name}</span>
                    <span
                      className={cn(
                        "ml-2 h-1.5 w-1.5 shrink-0 rounded-full",
                        site.is_active ? "bg-emerald-500" : "bg-gray-300"
                      )}
                    />
                  </Link>
                );
              })}
            </div>
          </div>
        ) : null}
      </nav>

      <div className="space-y-3 border-t border-gray-200 p-4">
        <div className="rounded-md border border-gray-200 bg-white p-3">
          <p className="truncate text-xs font-medium text-gray-900">
            {userEmail || "Authenticated Session"}
          </p>
          <p className="mt-0.5 text-[11px] capitalize text-gray-500">
            Role: {profile?.role?.replace("_", " ") ?? "editor"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex w-full items-center justify-center gap-2 rounded-md border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-100"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{navContent}</aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-gray-900/30"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full w-64 max-w-[80vw]">{navContent}</div>
        </div>
      ) : null}

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-gray-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-md border border-gray-200 p-2 text-gray-600 hover:bg-gray-50 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-medium text-gray-500">
              Central Editorial Operations
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/publishing"
              className="hidden rounded-md border border-gray-200 bg-white px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 sm:inline-flex"
            >
              Approval Queue
            </Link>
            <Link
              href="/articles/new"
              className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-gray-800"
            >
              <Plus className="h-4 w-4" />
              <span>New Article</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 space-y-5 bg-gray-50/60 px-4 py-6 sm:px-6 lg:px-8">
          {error ? (
            <div className="mx-auto max-w-6xl rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          {!loading && userId && !canManageAnyWebsite ? (
            <div className="mx-auto max-w-6xl rounded-lg border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div className="space-y-1.5 text-sm text-amber-900">
                  <p className="font-semibold">
                    Editorial access pending role or website membership assignment
                  </p>
                  <p className="text-xs leading-relaxed">
                    Your account is signed in, but Row Level Security requires either{" "}
                    <code>super_admin</code> in <code>public.user_profiles</code> or an active
                    record in <code>public.website_memberships</code> to manage articles.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {children}
        </main>
      </div>
    </div>
  );
}
