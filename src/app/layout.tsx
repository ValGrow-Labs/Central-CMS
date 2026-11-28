import type { Metadata } from "next";
import "./globals.css";
import { CmsProvider } from "@/lib/cms-store";
import { AppShell } from "@/components/AppShell";
import { ToastProvider } from "@/components/ToastProvider";

export const metadata: Metadata = {
  title: "Central CMS – Multi-Website Editorial Platform",
  description:
    "Unified content management dashboard for AI Watch MENA, Dubai Startups Daily, Gulf SaaS Review, MENA Cyber Wire, and Saudi Future Tech.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <ToastProvider>
          <CmsProvider>
            <AppShell>{children}</AppShell>
          </CmsProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
