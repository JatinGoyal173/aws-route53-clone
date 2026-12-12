"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const router = useRouter();

  const [authType, setAuthType] = useState<"iam" | "root">("iam");
  const [accountId, setAccountId] = useState("1234-5678-9012");
  const [email, setEmail] = useState("demo@aws-route53.local");
  const [password, setPassword] = useState("route53demo");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && user) {
      router.replace("/hosted-zones");
    }
  }, [loading, user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login({
        email,
        password,
        auth_type: authType,
        account_id: accountId,
      });
      router.replace("/hosted-zones");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = () => {
    setAuthType("iam");
    setAccountId("1234-5678-9012");
    setEmail("demo@aws-route53.local");
    setPassword("route53demo");
    setError("");
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--aws-surface)] text-[var(--aws-text)]">
      {/* Minimal AWS Sign-in Top Header */}
      <header className="px-6 py-4 border-b border-[var(--aws-border-subtle)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <svg viewBox="0 0 64 38" className="h-7 w-11" aria-hidden="true">
            <text
              x="4"
              y="22"
              fill="currentColor"
              fontSize="20"
              fontWeight="700"
              fontFamily="Arial, sans-serif"
              letterSpacing="-0.5"
            >
              aws
            </text>
            <path
              d="M8 29 C22 36, 42 36, 55 27"
              fill="none"
              stroke="#ff9900"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M50 25 L57 26.5 L53.5 32.5"
              fill="none"
              stroke="#ff9900"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="text-sm font-semibold text-[var(--aws-text-secondary)]">
            Management Console — Route 53
          </span>
        </div>
      </header>

      {/* Center Sign-In Card */}
      <div className="flex-1 flex items-center justify-center px-4 py-10 bg-[var(--aws-bg)]">
        <div className="w-full max-w-md bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-sm p-7">
          <h1 className="text-[22px] font-bold mb-1">Sign in</h1>
          <p className="text-[13px] text-[var(--aws-text-secondary)] mb-5">
            Sign in to access Amazon Route 53 DNS management.
          </p>

          {error && (
            <div className="mb-4 p-3 rounded border border-[#d91515] bg-[#d91515]/10 text-[#d91515] text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-[13px]">
            {/* Identity Type Radio Cards */}
            <div className="space-y-2">
              <label
                className={`flex items-start gap-2.5 p-3 rounded border cursor-pointer ${
                  authType === "root"
                    ? "border-[var(--aws-blue)] bg-[var(--aws-row-selected)]"
                    : "border-[var(--aws-border)]"
                }`}
              >
                <input
                  type="radio"
                  name="authType"
                  checked={authType === "root"}
                  onChange={() => setAuthType("root")}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold">Root user</div>
                  <div className="text-xs text-[var(--aws-text-secondary)]">
                    Account owner that performs tasks requiring unrestricted access.
                  </div>
                </div>
              </label>

              <label
                className={`flex items-start gap-2.5 p-3 rounded border cursor-pointer ${
                  authType === "iam"
                    ? "border-[var(--aws-blue)] bg-[var(--aws-row-selected)]"
                    : "border-[var(--aws-border)]"
                }`}
              >
                <input
                  type="radio"
                  name="authType"
                  checked={authType === "iam"}
                  onChange={() => setAuthType("iam")}
                  className="mt-0.5"
                />
                <div>
                  <div className="font-bold">IAM user</div>
                  <div className="text-xs text-[var(--aws-text-secondary)]">
                    User within an account that performs daily tasks.
                  </div>
                </div>
              </label>
            </div>

            {authType === "iam" && (
              <div>
                <label className="block font-bold mb-1">
                  Account ID (12 digits) or account alias
                </label>
                <input
                  type="text"
                  required
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] font-mono text-xs"
                />
              </div>
            )}

            <div>
              <label className="block font-bold mb-1">
                {authType === "root" ? "Root user email address" : "IAM user email or username"}
              </label>
              <input
                type="text"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="demo@aws-route53.local"
                className="w-full px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
              />
            </div>

            <div>
              <label className="block font-bold mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2 px-4 rounded font-bold bg-[#ec7211] hover:bg-[#dd6b10] text-white disabled:opacity-60 cursor-pointer"
            >
              {submitting ? "Signing in..." : "Sign in"}
            </button>
          </form>

          {/* Demo Helper Box */}
          <div className="mt-5 p-3 rounded border border-[var(--aws-border-subtle)] bg-[var(--aws-surface-alt)] text-xs space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--aws-text)]">
                Mocked Demo Credentials
              </span>
              <button
                type="button"
                onClick={fillDemo}
                className="text-[var(--aws-blue)] hover:underline font-semibold cursor-pointer"
              >
                Use demo account
              </button>
            </div>
            <div className="text-[var(--aws-text-secondary)]">
              Email: <code className="font-mono">demo@aws-route53.local</code>
            </div>
            <div className="text-[var(--aws-text-secondary)]">
              Password: <code className="font-mono">route53demo</code>
            </div>
            <div className="text-[11px] text-[var(--aws-text-muted)] pt-0.5">
              Or sign in with any new email &amp; password to create a persistent local workspace.
            </div>
          </div>
        </div>
      </div>

      <footer className="px-6 py-3 border-t border-[var(--aws-border-subtle)] text-center text-xs text-[var(--aws-text-muted)]">
        AWS Route 53 Clone — Mocked AWS IAM &amp; Account Session
      </footer>
    </div>
  );
}
