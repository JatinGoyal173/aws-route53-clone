"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import AwsShell from "@/components/AwsShell";
import {
  DeleteHostedZonesModal,
  EditHostedZoneModal,
} from "@/components/HostedZoneModal";
import { zonesApi } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { HostedZone, TagItem, ZoneType } from "@/lib/types";

export default function HostedZonesPage() {
  const { user, addFlash } = useAuth();
  const [zones, setZones] = useState<HostedZone[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [zoneTypeFilter, setZoneTypeFilter] = useState<"all" | ZoneType>("all");
  const [sortBy, setSortBy] = useState<
    "domain_name" | "zone_type" | "record_count" | "created_at"
  >("domain_name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingZone, setEditingZone] = useState<HostedZone | null>(null);
  const [zonesToDelete, setZonesToDelete] = useState<HostedZone[]>([]);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const fetchZones = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await zonesApi.list({
        search,
        zone_type: zoneTypeFilter,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: pageSize,
      });
      setZones(res.items);
      setTotal(res.total);
      setTotalPages(res.total_pages);
      setSelectedIds(new Set());
    } catch (err) {
      addFlash({
        type: "error",
        title: "Failed to load hosted zones",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoading(false);
    }
  }, [user, search, zoneTypeFilter, sortBy, sortOrder, page, pageSize, addFlash]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchZones();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchZones]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");
      if (e.key === "/" && !isInput) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggleSort = (
    column: "domain_name" | "zone_type" | "record_count" | "created_at"
  ) => {
    if (sortBy === column) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(column);
      setSortOrder("asc");
    }
    setPage(1);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === zones.length && zones.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(zones.map((z) => z.id)));
    }
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedZones = zones.filter((z) => selectedIds.has(z.id));

  const handleSaveEdit = async (
    zoneId: string,
    payload: {
      description: string;
      zone_type: ZoneType;
      vpc_id?: string;
      vpc_region?: string;
      tags: TagItem[];
    }
  ) => {
    const updated = await zonesApi.update(zoneId, payload);
    addFlash({
      type: "success",
      title: `Hosted zone "${updated.domain_name}" updated`,
    });
    await fetchZones();
  };

  const handleConfirmDelete = async () => {
    if (zonesToDelete.length === 1) {
      await zonesApi.delete(zonesToDelete[0].id);
      addFlash({
        type: "success",
        title: `Hosted zone "${zonesToDelete[0].domain_name}" deleted`,
      });
    } else if (zonesToDelete.length > 1) {
      const res = await zonesApi.bulkDelete(zonesToDelete.map((z) => z.id));
      addFlash({
        type: "success",
        title: `Deleted ${res.deleted_count} hosted zones`,
      });
    }
    setZonesToDelete([]);
    await fetchZones();
  };

  const renderSortArrow = (col: string) => {
    if (sortBy !== col) return <span className="ml-1 opacity-40">↕</span>;
    return <span className="ml-1">{sortOrder === "asc" ? "▲" : "▼"}</span>;
  };

  return (
    <AwsShell
      breadcrumbs={[
        { label: "Route 53", href: "/hosted-zones" },
        { label: "Hosted zones" },
      ]}
    >
      <div className="space-y-4">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-bold">
              Hosted zones{" "}
              <span className="text-[var(--aws-text-secondary)] font-normal">
                ({total})
              </span>
            </h1>
            <p className="text-[13px] text-[var(--aws-text-secondary)] mt-0.5 max-w-3xl">
              A hosted zone is a container for records, and records contain information about
              how you want to route traffic for a specific domain.
            </p>
          </div>
        </div>

        {/* Cloudscape Table Container Card */}
        <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-sm overflow-hidden">
          {/* Action Toolbar */}
          <div className="px-4 py-3 border-b border-[var(--aws-border-subtle)] flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[16px] font-bold">
              Hosted zones ({total})
            </h2>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={fetchZones}
                title="Refresh"
                className="px-2.5 py-1.5 rounded border border-[var(--aws-border)] hover:bg-[var(--aws-row-hover)] text-[13px] cursor-pointer"
              >
                ↻
              </button>
              <button
                type="button"
                disabled={selectedZones.length !== 1}
                onClick={() => selectedZones.length === 1 && setEditingZone(selectedZones[0])}
                className="px-3.5 py-1.5 rounded border border-[var(--aws-border)] text-[13px] font-semibold hover:bg-[var(--aws-row-hover)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                Edit
              </button>
              <button
                type="button"
                disabled={selectedZones.length === 0}
                onClick={() => setZonesToDelete(selectedZones)}
                className="px-3.5 py-1.5 rounded border border-[var(--aws-border)] text-[13px] font-semibold hover:bg-[var(--aws-row-hover)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                Delete{selectedZones.length > 1 ? ` (${selectedZones.length})` : ""}
              </button>
              <Link
                href="/hosted-zones/create"
                className="px-4 py-1.5 rounded text-[13px] font-bold bg-[#ec7211] hover:bg-[#dd6b10] text-white"
              >
                Create hosted zone
              </Link>
            </div>
          </div>

          {/* Search, Filter & Pagination Bar */}
          <div className="px-4 py-2.5 border-b border-[var(--aws-border-subtle)] flex flex-wrap items-center justify-between gap-3 bg-[var(--aws-surface-alt)]">
            <div className="flex items-center gap-2 flex-wrap flex-1 min-w-[260px]">
              <div className="relative flex-1 max-w-md min-w-[200px]">
                <svg
                  className="w-3.5 h-3.5 text-[var(--aws-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Find hosted zones by domain name, ID, or description (/)"
                  className="w-full pl-8 pr-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-[13px]"
                />
              </div>

              <select
                value={zoneTypeFilter}
                onChange={(e) => {
                  setZoneTypeFilter(e.target.value as "all" | ZoneType);
                  setPage(1);
                }}
                aria-label="Filter by zone type"
                className="px-2.5 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-[13px]"
              >
                <option value="all">All types</option>
                <option value="Public">Public</option>
                <option value="Private">Private</option>
              </select>
            </div>

            {/* Pagination Controls */}
            <div className="flex items-center gap-3 text-[13px]">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2 py-1 rounded border border-[var(--aws-border)] disabled:opacity-40 cursor-pointer"
                  aria-label="Previous page"
                >
                  &lt;
                </button>
                <span className="px-2 font-medium">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2 py-1 rounded border border-[var(--aws-border)] disabled:opacity-40 cursor-pointer"
                  aria-label="Next page"
                >
                  &gt;
                </button>
              </div>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                aria-label="Items per page"
                className="px-2 py-1 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-xs"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[var(--aws-border)] bg-[var(--aws-surface-alt)] text-[var(--aws-text-secondary)]">
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      checked={zones.length > 0 && selectedIds.size === zones.length}
                      onChange={toggleSelectAll}
                      aria-label="Select all hosted zones"
                    />
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => toggleSort("domain_name")}
                      className="hover:text-[var(--aws-text)] cursor-pointer"
                    >
                      Hosted zone name{renderSortArrow("domain_name")}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => toggleSort("zone_type")}
                      className="hover:text-[var(--aws-text)] cursor-pointer"
                    >
                      Type{renderSortArrow("zone_type")}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      onClick={() => toggleSort("record_count")}
                      className="hover:text-[var(--aws-text)] cursor-pointer"
                    >
                      Record count{renderSortArrow("record_count")}
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-bold">Description</th>
                  <th className="px-3 py-2.5 font-bold">Hosted zone ID</th>
                  <th className="px-3 py-2.5 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-10 text-center text-[var(--aws-text-secondary)]"
                    >
                      Loading hosted zones...
                    </td>
                  </tr>
                ) : zones.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center">
                      <div className="font-bold mb-1">No hosted zones</div>
                      <p className="text-xs text-[var(--aws-text-secondary)] mb-3">
                        {search || zoneTypeFilter !== "all"
                          ? "No hosted zones match your current search or filter."
                          : "Create a hosted zone to start managing DNS records."}
                      </p>
                      <Link
                        href="/hosted-zones/create"
                        className="inline-block px-4 py-1.5 rounded text-xs font-bold bg-[#ec7211] hover:bg-[#dd6b10] text-white"
                      >
                        Create hosted zone
                      </Link>
                    </td>
                  </tr>
                ) : (
                  zones.map((zone) => {
                    const selected = selectedIds.has(zone.id);
                    return (
                      <tr
                        key={zone.id}
                        className={`border-b border-[var(--aws-border-subtle)] transition-colors ${
                          selected
                            ? "bg-[var(--aws-row-selected)]"
                            : "hover:bg-[var(--aws-row-hover)]"
                        }`}
                      >
                        <td className="px-4 py-2.5">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => toggleRow(zone.id)}
                            aria-label={`Select ${zone.domain_name}`}
                          />
                        </td>
                        <td className="px-3 py-2.5 font-semibold">
                          <Link
                            href={`/hosted-zones/${zone.id}`}
                            className="text-[var(--aws-blue)] hover:underline"
                          >
                            {zone.domain_name}
                          </Link>
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${
                              zone.zone_type === "Public"
                                ? "border-[#037f0c]/30 bg-[#037f0c]/10 text-[#037f0c]"
                                : "border-[#0972d3]/30 bg-[#0972d3]/10 text-[var(--aws-blue)]"
                            }`}
                          >
                            {zone.zone_type}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">{zone.record_count}</td>
                        <td className="px-3 py-2.5 text-[var(--aws-text-secondary)] max-w-xs truncate">
                          {zone.description || "-"}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs text-[var(--aws-text-secondary)]">
                          {zone.id}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => setEditingZone(zone)}
                            className="text-xs text-[var(--aws-blue)] hover:underline font-medium cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setZonesToDelete([zone])}
                            className="text-xs text-[#d91515] hover:underline font-medium cursor-pointer"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <EditHostedZoneModal
        zone={editingZone}
        onClose={() => setEditingZone(null)}
        onSave={handleSaveEdit}
      />

      <DeleteHostedZonesModal
        zones={zonesToDelete}
        onClose={() => setZonesToDelete([])}
        onConfirm={handleConfirmDelete}
      />
    </AwsShell>
  );
}
