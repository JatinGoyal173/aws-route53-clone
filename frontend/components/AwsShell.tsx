"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface AwsShellProps {
  breadcrumbs: BreadcrumbItem[];
  children: React.ReactNode;
}

const SIDEBAR_GROUPS = [
  {
    title: null,
    items: [{ label: "Dashboard", href: "/dashboard" }],
  },
  {
    title: "DNS management",
    items: [{ label: "Hosted zones", href: "/hosted-zones" }],
  },
  {
    title: "Traffic management",
    items: [{ label: "Traffic policies", href: "/traffic-policies" }],
  },
  {
    title: "Availability monitoring",
    items: [{ label: "Health checks", href: "/health-checks" }],
  },
  {
    title: "Resolver",
    items: [{ label: "Resolver", href: "/resolver" }],
  },
  {
    title: "Profiles",
    items: [{ label: "Profiles", href: "/profiles" }],
  },
];

const QUICK_NAV_ITEMS = [
  { label: "Hosted zones", category: "DNS management", href: "/hosted-zones" },
  { label: "Create hosted zone", category: "Action", href: "/hosted-zones/create" },
  { label: "Dashboard", category: "Route 53", href: "/dashboard" },
  { label: "Traffic policies", category: "Traffic management", href: "/traffic-policies" },
  { label: "Health checks", category: "Availability monitoring", href: "/health-checks" },
  { label: "Resolver", category: "Resolver", href: "/resolver" },
  { label: "Profiles", category: "Profiles", href: "/profiles" },
];

export default function AwsShell({ breadcrumbs, children }: AwsShellProps) {
  const { user, loading, darkMode, toggleDarkMode, flashes, dismissFlash, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [globalQuery, setGlobalQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [openMenu, setOpenMenu] = useState<"services" | "settings" | "account" | "notifications" | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [copiedAcct, setCopiedAcct] = useState(false);

  const globalSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.altKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        globalSearchRef.current?.focus();
        setSearchFocused(true);
      } else if (e.key === "?" && !isInput) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpenMenu(null);
        setSearchFocused(false);
        setShortcutsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const filteredQuickNav = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return QUICK_NAV_ITEMS;
    return QUICK_NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [globalQuery]);

  const handleCopyAccount = () => {
    if (!user) return;
    navigator.clipboard?.writeText(user.account_id);
    setCopiedAcct(true);
    setTimeout(() => setCopiedAcct(false), 1800);
  };

  const handleSignOut = async () => {
    setOpenMenu(null);
    await logout();
    router.replace("/login");
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--aws-bg)] text-[var(--aws-text)]">
        <div className="flex items-center gap-3 text-sm text-[var(--aws-text-secondary)]">
          <span className="h-4 w-4 rounded-full border-2 border-[var(--aws-blue)] border-t-transparent animate-spin" />
          Loading AWS Route 53 Console...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--aws-bg)] text-[var(--aws-text)]">
      {/* Top AWS Global Navigation Header */}
      <header className="h-[44px] bg-[var(--aws-navy)] text-white flex items-center justify-between px-3 border-b border-[#111824] select-none sticky top-0 z-40">
        <div className="flex items-center gap-3 min-w-0">
          {/* AWS Logo */}
          <Link
            href="/hosted-zones"
            className="flex items-center gap-1.5 px-1.5 py-1 rounded hover:bg-[var(--aws-navy-hover)] shrink-0"
            title="AWS Management Console"
          >
            <svg viewBox="0 0 64 38" className="h-5 w-8" aria-hidden="true">
              <text
                x="4"
                y="22"
                fill="#ffffff"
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
          </Link>

          {/* Services Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu(openMenu === "services" ? null : "services")
              }
              className="flex items-center gap-1.5 px-2.5 py-1 rounded text-[13px] font-medium hover:bg-[var(--aws-navy-hover)] cursor-pointer"
            >
              <svg
                className="w-4 h-4 text-slate-300"
                viewBox="0 0 16 16"
                fill="currentColor"
              >
                <path d="M1 1h3v3H1V1zm5 0h3v3H6V1zm5 0h3v3h-3V1zM1 6h3v3H1V6zm5 0h3v3H6V6zm5 0h3v3h-3V6zM1 11h3v3H1v-3zm5 0h3v3H6v-3zm5 0h3v3h-3v-3z" />
              </svg>
              <span>Services</span>
            </button>

            {openMenu === "services" && (
              <div className="absolute left-0 mt-1.5 w-72 rounded bg-[var(--aws-surface)] text-[var(--aws-text)] shadow-xl border border-[var(--aws-border)] p-3 z-50">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--aws-text-muted)] mb-2">
                  Networking &amp; Content Delivery
                </div>
                <Link
                  href="/hosted-zones"
                  onClick={() => setOpenMenu(null)}
                  className="flex items-center justify-between px-2.5 py-2 rounded bg-[var(--aws-row-selected)] text-[var(--aws-blue)] font-semibold text-[13px]"
                >
                  <span>Route 53</span>
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-orange-500/15 text-[#ec7211]">
                    Active
                  </span>
                </Link>
                <div className="mt-3 pt-2 border-t border-[var(--aws-border-subtle)] text-[12px] text-[var(--aws-text-secondary)] space-y-1">
                  <div className="flex justify-between px-2 py-1 opacity-70">
                    <span>VPC</span>
                    <span>Mocked</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 opacity-70">
                    <span>IAM</span>
                    <span>Mocked</span>
                  </div>
                  <div className="flex justify-between px-2 py-1 opacity-70">
                    <span>CloudFront</span>
                    <span>Mocked</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Global Console Search */}
          <div className="relative hidden sm:block w-64 md:w-96">
            <div className="flex items-center bg-[#161e2d] border border-[#4b5868] rounded px-2.5 py-1 focus-within:border-[#ff9900]">
              <svg
                className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                ref={globalSearchRef}
                type="text"
                value={globalQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                onChange={(e) => setGlobalQuery(e.target.value)}
                placeholder="Search Route 53 features and pages"
                className="bg-transparent text-[13px] text-white placeholder-slate-400 w-full focus:outline-none"
              />
              <span className="text-[11px] text-slate-400 border border-slate-600 rounded px-1 ml-1.5 shrink-0">
                Alt+S
              </span>
            </div>

            {searchFocused && (
              <div className="absolute left-0 right-0 mt-1 rounded bg-[var(--aws-surface)] text-[var(--aws-text)] shadow-xl border border-[var(--aws-border)] py-1 z-50">
                {filteredQuickNav.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-[var(--aws-text-muted)]">
                    No matching Route 53 pages
                  </div>
                ) : (
                  filteredQuickNav.map((item) => (
                    <button
                      key={item.href}
                      type="button"
                      onMouseDown={() => {
                        setGlobalQuery("");
                        setSearchFocused(false);
                        router.push(item.href);
                      }}
                      className="w-full text-left px-3 py-1.5 hover:bg-[var(--aws-row-hover)] flex items-center justify-between text-[13px] cursor-pointer"
                    >
                      <span className="font-medium text-[var(--aws-blue)]">
                        {item.label}
                      </span>
                      <span className="text-[11px] text-[var(--aws-text-muted)]">
                        {item.category}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Global Bar Controls */}
        <div className="flex items-center gap-1.5 text-[13px]">
          {/* Keyboard shortcuts / Help */}
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            title="Keyboard shortcuts (?)"
            className="p-1.5 rounded hover:bg-[var(--aws-navy-hover)] text-slate-200 cursor-pointer"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="10" />
              <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
              <path d="M12 17h.01" />
            </svg>
          </button>

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu(openMenu === "notifications" ? null : "notifications")
              }
              title="Notifications"
              className="p-1.5 rounded hover:bg-[var(--aws-navy-hover)] text-slate-200 cursor-pointer relative"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </button>
            {openMenu === "notifications" && (
              <div className="absolute right-0 mt-1.5 w-72 rounded bg-[var(--aws-surface)] text-[var(--aws-text)] shadow-xl border border-[var(--aws-border)] p-3 z-50">
                <div className="font-semibold text-[13px] mb-1">Console Notifications</div>
                <p className="text-xs text-[var(--aws-text-secondary)]">
                  No active AWS Health events affecting Route 53 (Global).
                </p>
              </div>
            )}
          </div>

          {/* Settings (Dark Mode) */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu(openMenu === "settings" ? null : "settings")
              }
              title="Settings & Appearance"
              className="p-1.5 rounded hover:bg-[var(--aws-navy-hover)] text-slate-200 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
            {openMenu === "settings" && (
              <div className="absolute right-0 mt-1.5 w-64 rounded bg-[var(--aws-surface)] text-[var(--aws-text)] shadow-xl border border-[var(--aws-border)] p-3 z-50">
                <div className="font-semibold text-[13px] mb-2">Display settings</div>
                <div className="flex items-center justify-between py-1">
                  <span className="text-[13px]">Dark mode</span>
                  <button
                    type="button"
                    onClick={toggleDarkMode}
                    className={`w-10 h-5 rounded-full transition-colors relative cursor-pointer ${
                      darkMode ? "bg-[var(--aws-blue)]" : "bg-slate-400"
                    }`}
                    aria-label="Toggle dark mode"
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                        darkMode ? "translate-x-5" : ""
                      }`}
                    />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Global Region Indicator */}
          <div className="hidden md:flex items-center gap-1 px-2 py-1 text-[13px] text-slate-200 border-l border-slate-700 pl-2.5">
            <span>Global</span>
          </div>

          {/* Account Menu */}
          <div className="relative border-l border-slate-700 pl-1.5">
            <button
              type="button"
              onClick={() =>
                setOpenMenu(openMenu === "account" ? null : "account")
              }
              className="flex items-center gap-1.5 px-2 py-1 rounded hover:bg-[var(--aws-navy-hover)] cursor-pointer text-[13px]"
            >
              <span className="truncate max-w-[140px] font-medium">
                {user.display_name}
              </span>
              <span className="hidden lg:inline text-slate-300">
                @ {user.account_id}
              </span>
              <svg className="w-3.5 h-3.5 text-slate-300" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

            {openMenu === "account" && (
              <div className="absolute right-0 mt-1.5 w-72 rounded bg-[var(--aws-surface)] text-[var(--aws-text)] shadow-xl border border-[var(--aws-border)] p-3 z-50">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-[var(--aws-border-subtle)]">
                  <div>
                    <div className="text-xs text-[var(--aws-text-muted)]">
                      Account ID
                    </div>
                    <div className="font-mono text-[13px] font-semibold">
                      {user.account_id}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyAccount}
                    className="text-xs px-2 py-1 rounded border border-[var(--aws-border)] hover:bg-[var(--aws-row-hover)] cursor-pointer"
                  >
                    {copiedAcct ? "Copied" : "Copy"}
                  </button>
                </div>
                <div className="text-xs text-[var(--aws-text-secondary)] mb-3 space-y-0.5">
                  <div>
                    Signed in as:{" "}
                    <span className="font-semibold text-[var(--aws-text)]">
                      {user.email}
                    </span>
                  </div>
                  <div>
                    Identity type:{" "}
                    <span className="uppercase font-medium">{user.auth_type}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full py-1.5 px-3 rounded text-[13px] font-semibold bg-[#ec7211] hover:bg-[#dd6b10] text-white cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Console Body: Left Sidebar + Workspace */}
      <div className="flex flex-1 min-h-0">
        {/* Left Route 53 Navigation Drawer */}
        {sidebarOpen ? (
          <aside className="w-[235px] shrink-0 bg-[var(--aws-surface)] border-r border-[var(--aws-border)] flex flex-col">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--aws-border-subtle)]">
              <Link
                href="/hosted-zones"
                className="text-[16px] font-bold text-[var(--aws-text)] tracking-tight"
              >
                Route 53
              </Link>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                title="Collapse navigation"
                className="p-1 rounded text-[var(--aws-text-muted)] hover:bg-[var(--aws-row-hover)] cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-3 text-[13px]">
              {SIDEBAR_GROUPS.map((group, idx) => (
                <div
                  key={idx}
                  className={
                    idx > 0 ? "pt-2 border-t border-[var(--aws-border-subtle)]" : ""
                  }
                >
                  {group.title && (
                    <div className="px-2.5 pb-1.5 text-[12px] font-bold text-[var(--aws-text-secondary)]">
                      {group.title}
                    </div>
                  )}
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const active =
                        pathname === item.href ||
                        (item.href !== "/dashboard" &&
                          pathname.startsWith(item.href));
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            className={`block px-2.5 py-1.5 rounded transition-colors ${
                              active
                                ? "text-[var(--aws-blue)] font-bold bg-[var(--aws-row-selected)] border-l-2 border-[var(--aws-blue)]"
                                : "text-[var(--aws-text)] hover:bg-[var(--aws-row-hover)] hover:text-[var(--aws-blue)]"
                            }`}
                          >
                            {item.label}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </nav>
          </aside>
        ) : (
          <div className="w-10 shrink-0 bg-[var(--aws-surface)] border-r border-[var(--aws-border)] flex flex-col items-center pt-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              title="Open Route 53 navigation"
              className="p-1.5 rounded text-[var(--aws-text-secondary)] hover:bg-[var(--aws-row-hover)] cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        )}

        {/* Main Content Pane */}
        <main className="flex-1 min-w-0 flex flex-col">
          {/* Breadcrumbs */}
          <div className="px-6 py-2.5 text-[13px] flex items-center flex-wrap gap-1.5 border-b border-[var(--aws-border-subtle)] bg-[var(--aws-surface)]">
            {breadcrumbs.map((crumb, i) => (
              <React.Fragment key={i}>
                {i > 0 && (
                  <span className="text-[var(--aws-text-muted)] mx-0.5">&gt;</span>
                )}
                {crumb.href ? (
                  <Link
                    href={crumb.href}
                    className="text-[var(--aws-blue)] hover:underline font-medium"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-[var(--aws-text-secondary)] font-medium">
                    {crumb.label}
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>

          {/* Flashbar Notifications */}
          {flashes.length > 0 && (
            <div className="px-6 pt-4 space-y-2">
              {flashes.map((f) => {
                const styles = {
                  success: "bg-[#037f0c] text-white border-[#037f0c]",
                  error: "bg-[#d91515] text-white border-[#d91515]",
                  info: "bg-[#0972d3] text-white border-[#0972d3]",
                  warning: "bg-[#9a6700] text-white border-[#9a6700]",
                }[f.type];
                return (
                  <div
                    key={f.id}
                    className={`flex items-start justify-between gap-3 px-4 py-2.5 rounded border shadow-sm text-[13px] ${styles}`}
                    role="status"
                  >
                    <div>
                      <span className="font-bold">{f.title}</span>
                      {f.message && <span className="ml-2 opacity-95">{f.message}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => dismissFlash(f.id)}
                      className="text-white/90 hover:text-white font-bold px-1 cursor-pointer"
                      aria-label="Dismiss notification"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="p-6 flex-1">{children}</div>
        </main>
      </div>

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-2xl max-w-md w-full p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--aws-border-subtle)]">
              <h2 className="text-[16px] font-bold">Keyboard Shortcuts</h2>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="text-[var(--aws-text-muted)] hover:text-[var(--aws-text)] text-lg cursor-pointer"
              >
                ×
              </button>
            </div>
            <div className="py-3 space-y-2.5 text-[13px]">
              <div className="flex justify-between">
                <span>Focus console quick search</span>
                <kbd className="px-2 py-0.5 rounded border border-[var(--aws-border)] bg-[var(--aws-surface-alt)] font-mono text-xs">
                  Alt + S
                </kbd>
              </div>
              <div className="flex justify-between">
                <span>Focus table search bar</span>
                <kbd className="px-2 py-0.5 rounded border border-[var(--aws-border)] bg-[var(--aws-surface-alt)] font-mono text-xs">
                  /
                </kbd>
              </div>
              <div className="flex justify-between">
                <span>Toggle shortcuts reference</span>
                <kbd className="px-2 py-0.5 rounded border border-[var(--aws-border)] bg-[var(--aws-surface-alt)] font-mono text-xs">
                  ?
                </kbd>
              </div>
              <div className="flex justify-between">
                <span>Close active modal or dropdown</span>
                <kbd className="px-2 py-0.5 rounded border border-[var(--aws-border)] bg-[var(--aws-surface-alt)] font-mono text-xs">
                  Esc
                </kbd>
              </div>
            </div>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="px-4 py-1.5 rounded text-[13px] font-semibold bg-[#ec7211] hover:bg-[#dd6b10] text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
