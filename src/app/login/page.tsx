"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isAuthorizedSuperAdmin } from "@/lib/supabase/auth-check";

function sanitizeNextPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/";
  }
  return rawNext;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeNextPath(searchParams.get("next"));
  const errorParam = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(
    errorParam === "unauthorized"
      ? "Access denied: your account does not have active Super Admin permissions for Central CMS."
      : null
  );

  useEffect(() => {
    if (errorParam === "unauthorized") {
      const supabase = createClient();
      void fetch("/auth/signout", { method: "POST" }).catch(() => undefined);
      void supabase.auth.signOut();
    }
  }, [errorParam]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);

    try {
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail || !password) {
        setError("Please enter both your administrator email and password.");
        return;
      }

      const supabase = createClient();
      const { data: signInData, error: signInError } =
        await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
      if (signInError || !signInData.user) {
        const rawMessage = signInError?.message || "Authentication failed.";
        setError(
          rawMessage === "Invalid login credentials"
            ? "Invalid login credentials. Please verify your email and password."
            : rawMessage
        );
        return;
      }

      const isAuthorized = await isAuthorizedSuperAdmin(supabase, signInData.user.id);

      if (!isAuthorized) {
        await fetch("/auth/signout", { method: "POST" }).catch(() => undefined);
        await supabase.auth.signOut();
        setError(
          "Access denied: your account does not have active Super Admin permissions for Central CMS."
        );
        return;
      }

      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setNotice(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError("Enter your administrator email address first to send a password reset link.");
      return;
    }

    setResetting(true);
    try {
      const supabase = createClient();
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(
        normalizedEmail,
        {
          redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password`,
        }
      );
      if (resetError) {
        setError(resetError.message);
        return;
      }
      setNotice(
        `If an account exists for ${normalizedEmail}, a password reset link has been sent to that email.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send password reset email.");
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-12">
      <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gray-900 text-xs font-semibold tracking-wide text-white">
            CM
          </div>
          <div>
            <h1 className="text-lg font-semibold text-gray-900">Central CMS</h1>
            <p className="text-xs text-gray-500">
              Unified Multi-Website Editorial Administration
            </p>
          </div>
        </div>

        <div className="mt-6 border-t border-gray-100 pt-5">
          <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
            <Lock className="h-4 w-4 text-gray-500" />
            <h2>Administrator Sign In</h2>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            Access is restricted to authorized CMS administrators.
          </p>
        </div>

        {error ? (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
            {error}
          </div>
        ) : null}

        {notice ? (
          <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
            {notice}
          </div>
        ) : null}

        <form onSubmit={handleSignIn} className="mt-5 space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Email Address
            </label>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@company.com"
                className="w-full rounded-md border border-gray-300 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                Password
              </label>
              <button
                type="button"
                disabled={resetting || submitting}
                onClick={() => void handlePasswordReset()}
                className="text-xs font-medium text-gray-600 hover:text-gray-900 hover:underline disabled:opacity-50"
              >
                {resetting ? "Sending..." : "Forgot password?"}
              </button>
            </div>
            <div className="relative mt-1.5">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-md border border-gray-300 bg-white py-2 pl-3 pr-10 text-sm text-gray-900 focus:border-gray-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-gray-600"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-gray-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-gray-50 text-sm text-gray-500">
          Loading...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
