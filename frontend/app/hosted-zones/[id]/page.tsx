"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AwsShell from "@/components/AwsShell";
import {
  DeleteHostedZonesModal,
  EditHostedZoneModal,
} from "@/components/HostedZoneModal";
import ImportBindModal from "@/components/ImportBindModal";
import RecordFormModal from "@/components/RecordFormModal";
import { recordsApi, zonesApi } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type {
  DnsRecord,
  HostedZone,
  RecordType,
  RoutingPolicy,
  TagItem,
  ZoneType,
} from "@/lib/types";

const RECORD_TYPE_OPTIONS = [
  "all",
  "A",
  "AAAA",
  "CNAME",
  "TXT",
  "MX",
  "NS",
  "PTR",
  "SRV",
  "CAA",
  "SOA",
];

export default function HostedZoneDetailPage() {
  const params = useParams<{ id: string }>();
  const zoneId = params.id;
  const router = useRouter();
  const { user, addFlash } = useAuth();

  const [zone, setZone] = useState<HostedZone | null>(null);
  const [records, setRecords] = useState<DnsRecord[]>([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingZone, setLoadingZone] = useState(true);
  const [loadingRecords, setLoadingRecords] = useState(true);

  const [detailsOpen, setDetailsOpen] = useState(true);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const [search, setSearch] = useState("");
  const [recordTypeFilter, setRecordTypeFilter] = useState("all");
  const [policyFilter, setPolicyFilter] = useState("all");
  const [sortBy, setSortBy] = useState<
    "record_name" | "record_type" | "ttl" | "routing_policy"
  >("record_name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [selectedRecordIds, setSelectedRecordIds] = useState<Set<number>>(new Set());
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DnsRecord | null>(null);
  const [recordsToDelete, setRecordsToDelete] = useState<DnsRecord[]>([]);

  const [editZoneOpen, setEditZoneOpen] = useState(false);
  const [deleteZoneOpen, setDeleteZoneOpen] = useState(false);
  const [importBindOpen, setImportBindOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const fetchZone = useCallback(async () => {
    if (!user || !zoneId) return;
    setLoadingZone(true);
    try {
      const z = await zonesApi.get(zoneId);
      setZone(z);
    } catch (err) {
      addFlash({
        type: "error",
        title: "Hosted zone not found",
        message: err instanceof Error ? err.message : undefined,
      });
      router.replace("/hosted-zones");
    } finally {
      setLoadingZone(false);
    }
  }, [user, zoneId, addFlash, router]);

  const fetchRecords = useCallback(async () => {
    if (!user || !zoneId) return;
    setLoadingRecords(true);
    try {
      const res = await recordsApi.list(zoneId, {
        search,
        record_type: recordTypeFilter,
        routing_policy: policyFilter,
        sort_by: sortBy,
        sort_order: sortOrder,
        page,
        page_size: pageSize,
      });
      setRecords(res.items);
      setTotalRecords(res.total);
      setTotalPages(res.total_pages);
      setSelectedRecordIds(new Set());
    } catch (err) {
      addFlash({
        type: "error",
        title: "Failed to load DNS records",
        message: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setLoadingRecords(false);
    }
  }, [
    user,
    zoneId,
    search,
    recordTypeFilter,
    policyFilter,
    sortBy,
    sortOrder,
    page,
    pageSize,
    addFlash,
  ]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchZone();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchZone]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchRecords();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRecords]);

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
    col: "record_name" | "record_type" | "ttl" | "routing_policy"
  ) => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(col);
      setSortOrder("asc");
    }
    setPage(1);
  };

  const toggleSelectAll = () => {
    if (selectedRecordIds.size === records.length && records.length > 0) {
      setSelectedRecordIds(new Set());
    } else {
      setSelectedRecordIds(new Set(records.map((r) => r.id)));
    }
  };

  const toggleRecordRow = (id: number) => {
    setSelectedRecordIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedRecords = records.filter((r) => selectedRecordIds.has(r.id));

  const handleSaveRecord = async (payload: {
    record_name: string;
    record_type: RecordType;
    ttl: number;
    routing_policy: RoutingPolicy;
    differentiator: string;
    is_alias: boolean;
    values: string[];
  }) => {
    if (editingRecord) {
      const updated = await recordsApi.update(zoneId, editingRecord.id, payload);
      addFlash({
        type: "success",
        title: `Record "${updated.record_name}" (${updated.record_type}) updated`,
      });
    } else {
      const created = await recordsApi.create(zoneId, payload);
      addFlash({
        type: "success",
        title: `Record "${created.record_name}" (${created.record_type}) created`,
      });
    }
    await Promise.all([fetchZone(), fetchRecords()]);
  };

  const handleConfirmDeleteRecords = async () => {
    if (recordsToDelete.length === 0) return;
    if (recordsToDelete.length === 1) {
      await recordsApi.delete(zoneId, recordsToDelete[0].id);
      addFlash({
        type: "success",
        title: `Record "${recordsToDelete[0].record_name}" deleted`,
      });
    } else {
      const res = await recordsApi.bulkDelete(
        zoneId,
        recordsToDelete.map((r) => r.id)
      );
      addFlash({
        type: "success",
        title: `Deleted ${res.deleted_count} DNS records`,
      });
    }
    setRecordsToDelete([]);
    await Promise.all([fetchZone(), fetchRecords()]);
  };

  const handleUpdateZone = async (
    targetZoneId: string,
    payload: {
      description: string;
      zone_type: ZoneType;
      vpc_id?: string;
      vpc_region?: string;
      tags: TagItem[];
    }
  ) => {
    const updated = await zonesApi.update(targetZoneId, payload);
    setZone(updated);
    addFlash({
      type: "success",
      title: `Hosted zone "${updated.domain_name}" updated`,
    });
  };

  const handleDeleteZone = async () => {
    if (!zone) return;
    await zonesApi.delete(zone.id);
    addFlash({
      type: "success",
      title: `Hosted zone "${zone.domain_name}" deleted`,
    });
    router.replace("/hosted-zones");
  };

  const handleImportBind = async (payload: {
    zone_file_content: string;
    replace_existing: boolean;
  }) => {
    const res = await recordsApi.importBind(zoneId, payload);
    addFlash({
      type: "success",
      title: `Imported ${res.imported_count} DNS record groups from BIND zone file`,
    });
    await Promise.all([fetchZone(), fetchRecords()]);
  };

  const handleExport = async (format: "json" | "bind") => {
    if (!zone) return;
    setExportMenuOpen(false);
    try {
      await zonesApi.exportZone(zone.id, zone.domain_name, format);
      addFlash({
        type: "info",
        title: `Exported ${zone.domain_name} as ${format.toUpperCase()}`,
      });
    } catch (err) {
      addFlash({
        type: "error",
        title: "Export failed",
        message: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const renderSortArrow = (col: string) => {
    if (sortBy !== col) return <span className="ml-1 opacity-40">↕</span>;
    return <span className="ml-1">{sortOrder === "asc" ? "▲" : "▼"}</span>;
  };

  return (
    <AwsShell
      breadcrumbs={[
        { label: "Route 53", href: "/hosted-zones" },
        { label: "Hosted zones", href: "/hosted-zones" },
        { label: zone?.domain_name || zoneId },
      ]}
    >
      {loadingZone || !zone ? (
        <div className="py-12 text-center text-[13px] text-[var(--aws-text-secondary)]">
          Loading hosted zone details...
        </div>
      ) : (
        <div className="space-y-5">
          {/* Hosted Zone Page Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-[22px] font-bold">{zone.domain_name}</h1>
              <span
                className={`inline-flex items-center px-2.5 py-0.5 rounded text-xs font-semibold border ${
                  zone.zone_type === "Public"
                    ? "border-[#037f0c]/30 bg-[#037f0c]/10 text-[#037f0c]"
                    : "border-[#0972d3]/30 bg-[#0972d3]/10 text-[var(--aws-blue)]"
                }`}
              >
                {zone.zone_type} hosted zone
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setEditZoneOpen(true)}
                className="px-3.5 py-1.5 rounded border border-[var(--aws-border)] text-[13px] font-semibold hover:bg-[var(--aws-row-hover)] cursor-pointer"
              >
                Edit hosted zone
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((prev) => !prev)}
                  className="px-3.5 py-1.5 rounded border border-[var(--aws-border)] text-[13px] font-semibold hover:bg-[var(--aws-row-hover)] cursor-pointer"
                >
                  Export ▾
                </button>
                {exportMenuOpen && (
                  <div className="absolute right-0 mt-1 w-44 rounded bg-[var(--aws-surface)] border border-[var(--aws-border)] shadow-lg py-1 z-30 text-[13px]">
                    <button
                      type="button"
                      onClick={() => handleExport("json")}
                      className="w-full text-left px-3 py-1.5 hover:bg-[var(--aws-row-hover)] cursor-pointer"
                    >
                      Export as JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExport("bind")}
                      className="w-full text-left px-3 py-1.5 hover:bg-[var(--aws-row-hover)] cursor-pointer"
                    >
                      Export as BIND (.zone)
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setDeleteZoneOpen(true)}
                className="px-3.5 py-1.5 rounded border border-[var(--aws-border)] text-[13px] font-semibold text-[#d91515] hover:bg-[#d91515]/10 cursor-pointer"
              >
                Delete zone
              </button>
            </div>
          </div>

          {/* Collapsible Hosted Zone Details Card */}
          <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setDetailsOpen((prev) => !prev)}
              className="w-full px-5 py-3 flex items-center justify-between text-left border-b border-[var(--aws-border-subtle)] hover:bg-[var(--aws-row-hover)] cursor-pointer"
            >
              <span className="text-[15px] font-bold">
                {detailsOpen ? "▾" : "▸"} Hosted zone details
              </span>
              <span className="text-xs text-[var(--aws-text-muted)]">
                ID: {zone.id}
              </span>
            </button>

            {detailsOpen && (
              <div className="p-5 grid grid-cols-1 md:grid-cols-3 gap-5 text-[13px]">
                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-[var(--aws-text-muted)] font-semibold">
                      Hosted zone name
                    </div>
                    <div className="font-semibold">{zone.domain_name}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--aws-text-muted)] font-semibold">
                      Hosted zone ID
                    </div>
                    <div className="font-mono text-xs">{zone.id}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--aws-text-muted)] font-semibold">
                      Record count
                    </div>
                    <div>{zone.record_count}</div>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-[var(--aws-text-muted)] font-semibold">
                      Type
                    </div>
                    <div>{zone.zone_type} hosted zone</div>
                  </div>
                  <div>
                    <div className="text-xs text-[var(--aws-text-muted)] font-semibold">
                      Description
                    </div>
                    <div className="text-[var(--aws-text-secondary)]">
                      {zone.description || "-"}
                    </div>
                  </div>
                  {zone.zone_type === "Private" && (
                    <div>
                      <div className="text-xs text-[var(--aws-text-muted)] font-semibold">
                        Associated VPC
                      </div>
                      <div className="font-mono text-xs">
                        {zone.vpc_id} ({zone.vpc_region})
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-[var(--aws-text-muted)] font-semibold mb-1">
                      Name servers
                    </div>
                    <ul className="font-mono text-xs space-y-0.5 text-[var(--aws-text-secondary)]">
                      {zone.name_servers.map((ns) => (
                        <li key={ns}>{ns}</li>
                      ))}
                    </ul>
                  </div>
                  {zone.tags.length > 0 && (
                    <div>
                      <div className="text-xs text-[var(--aws-text-muted)] font-semibold mb-1">
                        Tags
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {zone.tags.map((t, i) => (
                          <span
                            key={i}
                            className="px-2 py-0.5 rounded bg-[var(--aws-surface-alt)] border border-[var(--aws-border-subtle)] text-xs"
                          >
                            {t.key}: {t.value}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* DNS Records Table Card */}
          <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--aws-border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[16px] font-bold">
                Records ({totalRecords})
              </h2>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={fetchRecords}
                  title="Refresh records"
                  className="px-2.5 py-1.5 rounded border border-[var(--aws-border)] hover:bg-[var(--aws-row-hover)] text-[13px] cursor-pointer"
                >
                  ↻
                </button>
                <button
                  type="button"
                  onClick={() => setImportBindOpen(true)}
                  className="px-3.5 py-1.5 rounded border border-[var(--aws-border)] text-[13px] font-semibold hover:bg-[var(--aws-row-hover)] cursor-pointer"
                >
                  Import zone file
                </button>
                <button
                  type="button"
                  disabled={selectedRecords.length !== 1}
                  onClick={() => {
                    if (selectedRecords.length === 1) {
                      setEditingRecord(selectedRecords[0]);
                      setRecordModalOpen(true);
                    }
                  }}
                  className="px-3.5 py-1.5 rounded border border-[var(--aws-border)] text-[13px] font-semibold hover:bg-[var(--aws-row-hover)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  Edit record
                </button>
                <button
                  type="button"
                  disabled={selectedRecords.length === 0}
                  onClick={() => setRecordsToDelete(selectedRecords)}
                  className="px-3.5 py-1.5 rounded border border-[var(--aws-border)] text-[13px] font-semibold hover:bg-[var(--aws-row-hover)] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  Delete records
                  {selectedRecords.length > 1 ? ` (${selectedRecords.length})` : ""}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingRecord(null);
                    setRecordModalOpen(true);
                  }}
                  className="px-4 py-1.5 rounded text-[13px] font-bold bg-[#ec7211] hover:bg-[#dd6b10] text-white cursor-pointer"
                >
                  Create record
                </button>
              </div>
            </div>

            {/* Search, Filters & Pagination */}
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
                    placeholder="Search records by name, type, or value (/)"
                    className="w-full pl-8 pr-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-[13px]"
                  />
                </div>

                <select
                  value={recordTypeFilter}
                  onChange={(e) => {
                    setRecordTypeFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by record type"
                  className="px-2.5 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-[13px]"
                >
                  {RECORD_TYPE_OPTIONS.map((rt) => (
                    <option key={rt} value={rt}>
                      {rt === "all" ? "All types" : rt}
                    </option>
                  ))}
                </select>

                <select
                  value={policyFilter}
                  onChange={(e) => {
                    setPolicyFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by routing policy"
                  className="px-2.5 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-[13px]"
                >
                  <option value="all">All policies</option>
                  <option value="Simple">Simple</option>
                  <option value="Weighted">Weighted</option>
                  <option value="Latency">Latency</option>
                  <option value="Failover">Failover</option>
                </select>
              </div>

              <div className="flex items-center gap-3 text-[13px]">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-2 py-1 rounded border border-[var(--aws-border)] disabled:opacity-40 cursor-pointer"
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
                  className="px-2 py-1 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-xs"
                >
                  <option value={10}>10 / page</option>
                  <option value={25}>25 / page</option>
                  <option value={50}>50 / page</option>
                </select>
              </div>
            </div>

            {/* Records Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-[var(--aws-border)] bg-[var(--aws-surface-alt)] text-[var(--aws-text-secondary)]">
                    <th className="w-10 px-4 py-2.5">
                      <input
                        type="checkbox"
                        checked={
                          records.length > 0 &&
                          selectedRecordIds.size === records.length
                        }
                        onChange={toggleSelectAll}
                        aria-label="Select all records"
                      />
                    </th>
                    <th className="px-3 py-2.5 font-bold">
                      <button
                        type="button"
                        onClick={() => toggleSort("record_name")}
                        className="hover:text-[var(--aws-text)] cursor-pointer"
                      >
                        Record name{renderSortArrow("record_name")}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 font-bold">
                      <button
                        type="button"
                        onClick={() => toggleSort("record_type")}
                        className="hover:text-[var(--aws-text)] cursor-pointer"
                      >
                        Type{renderSortArrow("record_type")}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 font-bold">
                      <button
                        type="button"
                        onClick={() => toggleSort("routing_policy")}
                        className="hover:text-[var(--aws-text)] cursor-pointer"
                      >
                        Routing policy{renderSortArrow("routing_policy")}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 font-bold">Differentiator</th>
                    <th className="px-3 py-2.5 font-bold">Alias</th>
                    <th className="px-3 py-2.5 font-bold">Value/Route traffic to</th>
                    <th className="px-3 py-2.5 font-bold">
                      <button
                        type="button"
                        onClick={() => toggleSort("ttl")}
                        className="hover:text-[var(--aws-text)] cursor-pointer"
                      >
                        TTL (seconds){renderSortArrow("ttl")}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingRecords ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-4 py-10 text-center text-[var(--aws-text-secondary)]"
                      >
                        Loading DNS records...
                      </td>
                    </tr>
                  ) : records.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center">
                        <div className="font-bold mb-1">No matching records</div>
                        <p className="text-xs text-[var(--aws-text-secondary)] mb-3">
                          Create a DNS record or adjust your search/type filters.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    records.map((rec) => {
                      const selected = selectedRecordIds.has(rec.id);
                      return (
                        <tr
                          key={rec.id}
                          className={`border-b border-[var(--aws-border-subtle)] align-top transition-colors ${
                            selected
                              ? "bg-[var(--aws-row-selected)]"
                              : "hover:bg-[var(--aws-row-hover)]"
                          }`}
                        >
                          <td className="px-4 py-2.5">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleRecordRow(rec.id)}
                              aria-label={`Select ${rec.record_name}`}
                            />
                          </td>
                          <td className="px-3 py-2.5 font-semibold break-all">
                            {rec.record_name}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className="inline-block px-2 py-0.5 rounded bg-[var(--aws-surface-alt)] border border-[var(--aws-border-subtle)] font-mono text-xs font-semibold">
                              {rec.record_type}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">{rec.routing_policy}</td>
                          <td className="px-3 py-2.5 text-[var(--aws-text-secondary)]">
                            {rec.differentiator}
                          </td>
                          <td className="px-3 py-2.5">
                            {rec.is_alias ? "Yes" : "No"}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs space-y-0.5 max-w-sm break-all">
                            {rec.values.map((val, i) => (
                              <div key={i}>{val}</div>
                            ))}
                          </td>
                          <td className="px-3 py-2.5">{rec.ttl}</td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRecord(rec);
                                setRecordModalOpen(true);
                              }}
                              className="text-xs text-[var(--aws-blue)] hover:underline font-medium cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setRecordsToDelete([rec])}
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
      )}

      {/* Record Create / Edit Slide-Over */}
      {zone && (
        <RecordFormModal
          open={recordModalOpen}
          domainName={zone.domain_name}
          editingRecord={editingRecord}
          onClose={() => {
            setRecordModalOpen(false);
            setEditingRecord(null);
          }}
          onSubmit={handleSaveRecord}
        />
      )}

      {/* Delete Records Confirmation Modal */}
      {recordsToDelete.length > 0 && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--aws-border-subtle)] flex items-center justify-between">
              <h2 className="text-[16px] font-bold">
                Delete {recordsToDelete.length === 1 ? "record" : `${recordsToDelete.length} records`}
              </h2>
              <button
                type="button"
                onClick={() => setRecordsToDelete([])}
                className="text-lg text-[var(--aws-text-muted)] hover:text-[var(--aws-text)] cursor-pointer"
              >
                ×
              </button>
            </div>
            <div className="p-5 space-y-4 text-[13px]">
              <p>
                Are you sure you want to delete{" "}
                {recordsToDelete.length === 1
                  ? `the ${recordsToDelete[0].record_type} record for "${recordsToDelete[0].record_name}"`
                  : `these ${recordsToDelete.length} selected DNS records`}
                ?
              </p>
              <ul className="max-h-32 overflow-y-auto text-xs font-mono bg-[var(--aws-surface-alt)] border border-[var(--aws-border-subtle)] rounded p-2.5 space-y-1">
                {recordsToDelete.map((r) => (
                  <li key={r.id}>
                    {r.record_name} ({r.record_type})
                  </li>
                ))}
              </ul>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRecordsToDelete([])}
                  className="px-4 py-1.5 rounded border border-[var(--aws-border)] font-semibold hover:bg-[var(--aws-row-hover)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteRecords}
                  className="px-4 py-1.5 rounded font-bold bg-[#d91515] hover:bg-[#b51010] text-white cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit & Delete Hosted Zone Modals */}
      <EditHostedZoneModal
        zone={editZoneOpen ? zone : null}
        onClose={() => setEditZoneOpen(false)}
        onSave={handleUpdateZone}
      />

      <DeleteHostedZonesModal
        zones={deleteZoneOpen && zone ? [zone] : []}
        onClose={() => setDeleteZoneOpen(false)}
        onConfirm={handleDeleteZone}
      />

      {/* BIND Import Modal */}
      {zone && (
        <ImportBindModal
          open={importBindOpen}
          domainName={zone.domain_name}
          onClose={() => setImportBindOpen(false)}
          onImport={handleImportBind}
        />
      )}
    </AwsShell>
  );
}
