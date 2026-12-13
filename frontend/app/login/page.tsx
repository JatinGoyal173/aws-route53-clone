"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

type AuthMode = "signin" | "signup";
type SignInStep = "identify" | "authenticate";

export default function LoginPage() {
  const { user, loading, login } = useAuth();
  const router = useRouter();

  const [mode, setMode] = useState<AuthMode>("signin");
  const [step, setStep] = useState<SignInStep>("identify");
  const [authType, setAuthType] = useState<"root" | "iam">("root");

  const [rootEmail, setRootEmail] = useState("");
  const [accountId, setAccountId] = useState("1234-5678-9012");
  const [iamUsername, setIamUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");
  const [signupAccountName, setSignupAccountName] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!loading && user) {
      router.replace("/hosted-zones");
    }
  }, [loading, user, router]);

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (authType === "root") {
      if (!rootEmail.trim() || !rootEmail.includes("@")) {
        setError("Enter a valid root user email address.");
        return;
      }
    } else {
      if (!accountId.trim()) {
        setError("Enter a 12-digit AWS account ID or account alias.");
        return;
      }
    }
    setStep("authenticate");
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const identifier = authType === "root" ? rootEmail.trim() : iamUsername.trim();
    if (!identifier) {
      setError(
        authType === "root"
          ? "Enter your root user email address."
          : "Enter your IAM user name."
      );
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }

    setSubmitting(true);
    try {
      await login({
        email: identifier,
        password,
        auth_type: authType,
        account_id: accountId.trim() || "1234-5678-9012",
      });
      router.replace("/hosted-zones");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!signupEmail.trim() || !signupEmail.includes("@")) {
      setError("Enter a valid root user email address.");
      return;
    }
    if (signupPassword.length < 4) {
      setError("Password must be at least 4 characters.");
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const randomAcct = `${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(
        1000 + Math.random() * 9000
      )}-${Math.floor(1000 + Math.random() * 9000)}`;
      await login({
        email: signupEmail.trim(),
        password: signupPassword,
        auth_type: "root",
        account_id: signupAccountName.trim() ? randomAcct : "1234-5678-9012",
      });
      router.replace("/hosted-zones");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account creation failed");
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoUser = (targetType: "root" | "iam") => {
    setMode("signin");
    setAuthType(targetType);
    setError("");
    if (targetType === "root") {
      setRootEmail("demo@aws-route53.local");
      setPassword("route53demo");
    } else {
      setAccountId("1234-5678-9012");
      setIamUsername("route53-admin");
      setPassword("route53demo");
    }
    setStep("authenticate");
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-white text-[#16191f]">
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-10">
        <div className="w-full max-w-[920px] mb-8">
          <svg viewBox="0 0 88 52" className="h-11 w-20" aria-label="Amazon Web Services">
            <text
              x="2"
              y="28"
              fill="#232f3e"
              fontSize="26"
              fontWeight="700"
              fontFamily="Arial, sans-serif"
              letterSpacing="-0.8"
            >
              aws
            </text>
            <path
              d="M6 38 C26 48, 56 48, 76 34"
              fill="none"
              stroke="#ff9900"
              strokeWidth="3.8"
              strokeLinecap="round"
            />
            <path
              d="M69 32 L78 33.5 L74 41.5"
              fill="none"
              stroke="#ff9900"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="w-full max-w-[920px] grid grid-cols-1 md:grid-cols-12 gap-12 items-start">
          <div className="md:col-span-6 w-full max-w-[420px]">
            {mode === "signin" && step === "identify" && (
              <div>
                <h1 className="text-[28px] font-bold tracking-tight text-[#16191f] mb-5">
                  Sign in
                </h1>

                {error && (
                  <div className="mb-4 p-3 rounded border border-[#d91515] bg-[#fdf3f3] text-[#d91515] text-[13px] font-medium">
                    {error}
                  </div>
                )}

                <form onSubmit={handleNextStep} className="space-y-4 text-[14px]">
                  <div className="space-y-2.5">
                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                        authType === "root"
                          ? "border-[#0972d3] bg-[#f2f8fd] ring-1 ring-[#0972d3]"
                          : "border-[#aab7b8] bg-white hover:border-[#687078]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="authType"
                        checked={authType === "root"}
                        onChange={() => {
                          setAuthType("root");
                          setError("");
                        }}
                        className="mt-1 accent-[#0972d3]"
                      />
                      <div>
                        <div className="font-bold text-[#16191f]">Root user</div>
                        <div className="text-[13px] text-[#414d5c] leading-snug mt-0.5">
                          Account owner that performs tasks requiring unrestricted access.
                        </div>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                        authType === "iam"
                          ? "border-[#0972d3] bg-[#f2f8fd] ring-1 ring-[#0972d3]"
                          : "border-[#aab7b8] bg-white hover:border-[#687078]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="authType"
                        checked={authType === "iam"}
                        onChange={() => {
                          setAuthType("iam");
                          setError("");
                        }}
                        className="mt-1 accent-[#0972d3]"
                      />
                      <div>
                        <div className="font-bold text-[#16191f]">IAM user</div>
                        <div className="text-[13px] text-[#414d5c] leading-snug mt-0.5">
                          User within an account that performs daily tasks.
                        </div>
                      </div>
                    </label>
                  </div>

                  {authType === "root" ? (
                    <div className="pt-1">
                      <label className="block font-bold text-[#16191f] mb-1">
                        Root user email address
                      </label>
                      <input
                        type="email"
                        value={rootEmail}
                        onChange={(e) => setRootEmail(e.target.value)}
                        placeholder="username@example.com"
                        className="w-full px-3 py-2 rounded border border-[#7d8998] bg-white text-[14px] text-[#16191f] focus:border-[#0972d3] focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div className="pt-1">
                      <label className="block font-bold text-[#16191f] mb-1">
                        Account ID (12 digits) or account alias
                      </label>
                      <input
                        type="text"
                        value={accountId}
                        onChange={(e) => setAccountId(e.target.value)}
                        placeholder="1234-5678-9012"
                        className="w-full px-3 py-2 rounded border border-[#7d8998] bg-white text-[14px] text-[#16191f] font-mono focus:border-[#0972d3] focus:outline-none"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-full font-bold text-[14px] bg-[#0972d3] hover:bg-[#033160] text-white transition-colors cursor-pointer"
                  >
                    Next
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3 text-xs text-[#687078]">
                  <div className="flex-1 h-px bg-[#d5dbdb]" />
                  <span>New to AWS?</span>
                  <div className="flex-1 h-px bg-[#d5dbdb]" />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError("");
                  }}
                  className="w-full py-2 px-4 rounded-full font-bold text-[14px] border border-[#0972d3] text-[#0972d3] hover:bg-[#f2f8fd] transition-colors cursor-pointer"
                >
                  Create a new AWS account
                </button>
              </div>
            )}

            {mode === "signin" && step === "authenticate" && (
              <div>
                <h1 className="text-[28px] font-bold tracking-tight text-[#16191f] mb-2">
                  {authType === "root" ? "Root user sign in" : "Sign in as IAM user"}
                </h1>

                <div className="mb-5 p-3 rounded-lg bg-[#f8f9fa] border border-[#d5dbdb] flex items-center justify-between text-[13px]">
                  <div>
                    <div className="text-[#5f6b7a] text-xs">
                      {authType === "root" ? "Root user email" : "Account ID"}
                    </div>
                    <div className="font-bold text-[#16191f] font-mono">
                      {authType === "root" ? rootEmail : accountId}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep("identify");
                      setError("");
                    }}
                    className="text-[#0972d3] hover:underline font-semibold cursor-pointer"
                  >
                    Change
                  </button>
                </div>

                {error && (
                  <div className="mb-4 p-3 rounded border border-[#d91515] bg-[#fdf3f3] text-[#d91515] text-[13px] font-medium">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSignIn} className="space-y-4 text-[14px]">
                  {authType === "iam" && (
                    <div>
                      <label className="block font-bold text-[#16191f] mb-1">
                        IAM user name
                      </label>
                      <input
                        type="text"
                        value={iamUsername}
                        onChange={(e) => setIamUsername(e.target.value)}
                        placeholder="route53-admin"
                        autoFocus
                        className="w-full px-3 py-2 rounded border border-[#7d8998] bg-white text-[14px] text-[#16191f] focus:border-[#0972d3] focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="font-bold text-[#16191f]">Password</label>
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="text-xs text-[#0972d3] hover:underline cursor-pointer"
                      >
                        {showPassword ? "Hide" : "Show"}
                      </button>
                    </div>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      autoFocus={authType === "root"}
                      className="w-full px-3 py-2 rounded border border-[#7d8998] bg-white text-[14px] text-[#16191f] focus:border-[#0972d3] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-full font-bold text-[14px] bg-[#0972d3] hover:bg-[#033160] text-white disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? "Signing in..." : "Sign in"}
                  </button>
                </form>

                <div className="mt-4 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthType(authType === "root" ? "iam" : "root");
                      setStep("identify");
                      setError("");
                    }}
                    className="text-[13px] text-[#0972d3] hover:underline font-medium cursor-pointer"
                  >
                    {authType === "root"
                      ? "Sign in as an IAM user"
                      : "Sign in using root user email"}
                  </button>
                </div>
              </div>
            )}

            {mode === "signup" && (
              <div>
                <h1 className="text-[28px] font-bold tracking-tight text-[#16191f] mb-1">
                  Sign up for AWS
                </h1>
                <p className="text-[13px] text-[#414d5c] mb-5">
                  Create a new account to access Amazon Route 53 DNS management.
                </p>

                {error && (
                  <div className="mb-4 p-3 rounded border border-[#d91515] bg-[#fdf3f3] text-[#d91515] text-[13px] font-medium">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSignUp} className="space-y-4 text-[14px]">
                  <div>
                    <label className="block font-bold text-[#16191f] mb-1">
                      Root user email address
                    </label>
                    <input
                      type="email"
                      required
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="username@example.com"
                      className="w-full px-3 py-2 rounded border border-[#7d8998] bg-white text-[14px] text-[#16191f] focus:border-[#0972d3] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#16191f] mb-1">
                      AWS account name
                    </label>
                    <input
                      type="text"
                      required
                      value={signupAccountName}
                      onChange={(e) => setSignupAccountName(e.target.value)}
                      placeholder="My Route 53 Workspace"
                      className="w-full px-3 py-2 rounded border border-[#7d8998] bg-white text-[14px] text-[#16191f] focus:border-[#0972d3] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#16191f] mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Create password"
                      className="w-full px-3 py-2 rounded border border-[#7d8998] bg-white text-[14px] text-[#16191f] focus:border-[#0972d3] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#16191f] mb-1">
                      Confirm password
                    </label>
                    <input
                      type="password"
                      required
                      value={signupConfirmPassword}
                      onChange={(e) => setSignupConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3 py-2 rounded border border-[#7d8998] bg-white text-[14px] text-[#16191f] focus:border-[#0972d3] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-full font-bold text-[14px] bg-[#0972d3] hover:bg-[#033160] text-white disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? "Creating account..." : "Verify email and create account"}
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3 text-xs text-[#687078]">
                  <div className="flex-1 h-px bg-[#d5dbdb]" />
                  <span>Already have an account?</span>
                  <div className="flex-1 h-px bg-[#d5dbdb]" />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setStep("identify");
                    setError("");
                  }}
                  className="w-full py-2 px-4 rounded-full font-bold text-[14px] border border-[#0972d3] text-[#0972d3] hover:bg-[#f2f8fd] transition-colors cursor-pointer"
                >
                  Sign in to an existing AWS account
                </button>
              </div>
            )}

            <p className="mt-5 text-[11px] text-[#5f6b7a] leading-relaxed">
              By continuing, you agree to the{" "}
              <span className="text-[#0972d3]">AWS Customer Agreement</span> or other
              agreement for AWS services, and the{" "}
              <span className="text-[#0972d3]">Privacy Notice</span>.
            </p>
          </div>

          <div className="md:col-span-6">
            <div className="rounded-xl overflow-hidden border border-[#d5dbdb] bg-gradient-to-br from-[#161e2d] via-[#232f3e] to-[#0f2942] text-white p-8 shadow-sm">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[#ff9900] text-xs font-semibold mb-5">
                Amazon Route 53
              </div>
              <h2 className="text-[24px] font-bold leading-snug mb-3">
                Highly available and scalable Cloud DNS web service
              </h2>
              <p className="text-[13px] text-slate-300 leading-relaxed mb-6">
                Manage public and private hosted zones, route traffic across global DNS
                records, and import or export BIND zone files from the AWS Management
                Console.
              </p>

              <div className="grid grid-cols-2 gap-3 mb-6 text-xs">
                <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                  <div className="font-bold text-white mb-0.5">Hosted Zones</div>
                  <div className="text-slate-300">Public &amp; Private VPC zones</div>
                </div>
                <div className="p-3 rounded-lg bg-white/5 border border-white/10">
                  <div className="font-bold text-white mb-0.5">DNS Records</div>
                  <div className="text-slate-300">A, AAAA, CNAME, MX, TXT, SRV</div>
                </div>
              </div>

              <div className="pt-4 border-t border-white/15 flex items-center justify-between gap-2 text-xs">
                <div className="text-slate-300">
                  Demo: <span className="font-mono text-white">demo@aws-route53.local</span> /{" "}
                  <span className="font-mono text-white">route53demo</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => fillDemoUser("root")}
                    className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 text-white font-semibold cursor-pointer"
                  >
                    Fill Root
                  </button>
                  <button
                    type="button"
                    onClick={() => fillDemoUser("iam")}
                    className="px-2.5 py-1 rounded bg-[#ec7211] hover:bg-[#dd6b10] text-white font-semibold cursor-pointer"
                  >
                    Fill IAM
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <footer className="px-6 py-4 border-t border-[#e9ebed] text-center text-[12px] text-[#5f6b7a]">
        © 2026, Amazon Web Services, Inc. or its affiliates. All rights reserved.
      </footer>
    </div>
  );
}
