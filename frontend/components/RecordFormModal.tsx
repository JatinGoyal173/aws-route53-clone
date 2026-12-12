"use client";

import React, { useState } from "react";
import type { DnsRecord, RecordType, RoutingPolicy } from "@/lib/types";

const RECORD_TYPES: RecordType[] = [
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

const RECORD_HINTS: Record<
  RecordType,
  { label: string; example: string; description: string }
> = {
  A: {
    label: "IPv4 address",
    example: "192.0.2.235",
    description: "Routes traffic to an IPv4 address (one IP per line).",
  },
  AAAA: {
    label: "IPv6 address",
    example: "2001:0db8:85a3:0:0:8a2e:0370:7334",
    description: "Routes traffic to an IPv6 address (one IP per line).",
  },
  CNAME: {
    label: "Canonical domain name",
    example: "www.example.net",
    description: "Maps a domain name to another canonical domain name.",
  },
  TXT: {
    label: "Text value",
    example: '"v=spf1 include:_spf.example.com ~all"',
    description: "Stores verification or SPF/DKIM text strings.",
  },
  MX: {
    label: "Priority and mail server",
    example: "10 mail.example.com",
    description: "Format: <priority> <mail-server-hostname>.",
  },
  NS: {
    label: "Name server hostname",
    example: "ns1.example.net",
    description: "Delegates a subdomain to authoritative name servers.",
  },
  PTR: {
    label: "Domain pointer hostname",
    example: "host.example.com",
    description: "Maps an IP address (in-addr.arpa) back to a hostname.",
  },
  SRV: {
    label: "Priority Weight Port Target",
    example: "10 5 5060 sipserver.example.com",
    description: "Format: <priority> <weight> <port> <target>.",
  },
  CAA: {
    label: "Flag Tag Value",
    example: '0 issue "letsencrypt.org"',
    description: 'Format: <flag> <issue|issuewild|iodef> "<ca-domain>".',
  },
  SOA: {
    label: "Start of Authority",
    example:
      "ns-1024.awsdns-00.org. awsdns-hostmaster.amazon.com. 1 7200 900 1209600 86400",
    description: "Authoritative zone metadata record.",
  },
};

interface RecordFormModalProps {
  open: boolean;
  domainName: string;
  editingRecord: DnsRecord | null;
  onClose: () => void;
  onSubmit: (payload: {
    record_name: string;
    record_type: RecordType;
    ttl: number;
    routing_policy: RoutingPolicy;
    differentiator: string;
    is_alias: boolean;
    values: string[];
  }) => Promise<void>;
}

function stripDomainSuffix(fqdn: string, domainName: string): string {
  const cleanFqdn = fqdn.replace(/\.$/, "").toLowerCase();
  const cleanDomain = domainName.replace(/\.$/, "").toLowerCase();
  if (cleanFqdn === cleanDomain) return "";
  if (cleanFqdn.endsWith(`.${cleanDomain}`)) {
    return cleanFqdn.slice(0, -(cleanDomain.length + 1));
  }
  return cleanFqdn;
}

function RecordFormInner({
  domainName,
  editingRecord,
  onClose,
  onSubmit,
}: Omit<RecordFormModalProps, "open">) {
  const [subdomain, setSubdomain] = useState(
    editingRecord ? stripDomainSuffix(editingRecord.record_name, domainName) : ""
  );
  const [recordType, setRecordType] = useState<RecordType>(
    editingRecord ? editingRecord.record_type : "A"
  );
  const [valuesText, setValuesText] = useState(
    editingRecord ? editingRecord.values.join("\n") : ""
  );
  const [ttl, setTtl] = useState(editingRecord ? String(editingRecord.ttl) : "300");
  const [routingPolicy, setRoutingPolicy] = useState<RoutingPolicy>(
    editingRecord ? editingRecord.routing_policy : "Simple"
  );
  const [differentiator, setDifferentiator] = useState(
    editingRecord ? editingRecord.differentiator || "-" : "-"
  );
  const [isAlias, setIsAlias] = useState(
    editingRecord ? editingRecord.is_alias : false
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const hint = RECORD_HINTS[recordType];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const values = valuesText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

    if (values.length === 0) {
      setError("Enter at least one record value.");
      return;
    }

    const parsedTtl = Number(ttl);
    if (!Number.isInteger(parsedTtl) || parsedTtl < 0) {
      setError("TTL must be a non-negative integer.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const recordName = editingRecord
        ? subdomain.trim()
          ? `${subdomain.trim()}.${domainName}`
          : domainName
        : subdomain.trim();

      await onSubmit({
        record_name: recordName,
        record_type: recordType,
        ttl: parsedTtl,
        routing_policy: routingPolicy,
        differentiator: differentiator.trim() || "-",
        is_alias: isAlias,
        values,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save record");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-end z-50">
      <div className="bg-[var(--aws-surface)] border-l border-[var(--aws-border)] h-full max-w-xl w-full flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-[var(--aws-border-subtle)] flex items-center justify-between">
          <div>
            <h2 className="text-[18px] font-bold">
              {editingRecord ? "Edit record" : "Create record"}
            </h2>
            <p className="text-xs text-[var(--aws-text-secondary)]">
              Hosted zone: {domainName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-xl text-[var(--aws-text-muted)] hover:text-[var(--aws-text)] px-1 cursor-pointer"
          >
            ×
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-6 space-y-5 text-[13px]"
        >
          {error && (
            <div className="p-3 rounded border border-[#d91515] bg-[#d91515]/10 text-[#d91515] text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block font-bold mb-1">Record name</label>
            <div className="flex items-stretch">
              <input
                type="text"
                value={subdomain}
                onChange={(e) => setSubdomain(e.target.value)}
                placeholder="Leave blank for apex domain (e.g. www, api)"
                className="flex-1 px-3 py-1.5 rounded-l border border-r-0 border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
              />
              <span className="px-3 py-1.5 rounded-r border border-[var(--aws-border)] bg-[var(--aws-surface-alt)] text-[var(--aws-text-secondary)] font-mono text-xs flex items-center">
                .{domainName}
              </span>
            </div>
            <p className="text-[11px] text-[var(--aws-text-muted)] mt-1">
              Full record name:{" "}
              <span className="font-mono font-semibold text-[var(--aws-text)]">
                {subdomain.trim() ? `${subdomain.trim()}.${domainName}` : domainName}
              </span>
            </p>
          </div>

          <div>
            <label className="block font-bold mb-1">Record type</label>
            <select
              value={recordType}
              onChange={(e) => setRecordType(e.target.value as RecordType)}
              className="w-full px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
            >
              {RECORD_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {rt} — {RECORD_HINTS[rt].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold">Value</label>
              <button
                type="button"
                onClick={() => setValuesText(hint.example)}
                className="text-xs text-[var(--aws-blue)] hover:underline cursor-pointer"
              >
                Insert example
              </button>
            </div>
            <textarea
              rows={4}
              value={valuesText}
              onChange={(e) => setValuesText(e.target.value)}
              placeholder={`Enter ${recordType} value (one per line), e.g.\n${hint.example}`}
              className="w-full px-3 py-2 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] font-mono text-xs"
            />
            <p className="text-[11px] text-[var(--aws-text-muted)] mt-1">
              {hint.description} Example: <code className="font-mono">{hint.example}</code>
            </p>
          </div>

          <div>
            <label className="block font-bold mb-1">TTL (seconds)</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                value={ttl}
                onChange={(e) => setTtl(e.target.value)}
                className="w-36 px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
              />
              <div className="flex gap-1.5 flex-wrap">
                {[60, 300, 3600, 86400].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTtl(String(preset))}
                    className={`px-2 py-1 rounded border text-xs cursor-pointer ${
                      ttl === String(preset)
                        ? "border-[var(--aws-blue)] bg-[var(--aws-row-selected)] text-[var(--aws-blue)] font-semibold"
                        : "border-[var(--aws-border)] hover:bg-[var(--aws-row-hover)]"
                    }`}
                  >
                    {preset}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold mb-1">Routing policy</label>
              <select
                value={routingPolicy}
                onChange={(e) => setRoutingPolicy(e.target.value as RoutingPolicy)}
                className="w-full px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
              >
                <option value="Simple">Simple routing</option>
                <option value="Weighted">Weighted</option>
                <option value="Latency">Latency</option>
                <option value="Failover">Failover</option>
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1">
                Differentiator - optional
              </label>
              <input
                type="text"
                value={differentiator}
                onChange={(e) => setDifferentiator(e.target.value)}
                placeholder="-"
                className="w-full px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={isAlias}
              onChange={(e) => setIsAlias(e.target.checked)}
            />
            <span className="font-semibold">Alias record (Route 53 AWS resource alias)</span>
          </label>

          <div className="pt-4 border-t border-[var(--aws-border-subtle)] flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded border border-[var(--aws-border)] font-semibold hover:bg-[var(--aws-row-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded font-bold bg-[#ec7211] hover:bg-[#dd6b10] text-white disabled:opacity-60 cursor-pointer"
            >
              {saving
                ? "Saving..."
                : editingRecord
                ? "Save changes"
                : "Create records"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function RecordFormModal(props: RecordFormModalProps) {
  if (!props.open) return null;
  return (
    <RecordFormInner
      key={props.editingRecord ? String(props.editingRecord.id) : "new"}
      domainName={props.domainName}
      editingRecord={props.editingRecord}
      onClose={props.onClose}
      onSubmit={props.onSubmit}
    />
  );
}
