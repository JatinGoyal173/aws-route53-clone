"use client";

import React, { useState } from "react";
import type { HostedZone, TagItem, ZoneType } from "@/lib/types";

interface EditHostedZoneModalProps {
  zone: HostedZone | null;
  onClose: () => void;
  onSave: (
    zoneId: string,
    payload: {
      description: string;
      zone_type: ZoneType;
      vpc_id?: string;
      vpc_region?: string;
      tags: TagItem[];
    }
  ) => Promise<void>;
}

function EditHostedZoneForm({
  zone,
  onClose,
  onSave,
}: {
  zone: HostedZone;
  onClose: () => void;
  onSave: EditHostedZoneModalProps["onSave"];
}) {
  const [description, setDescription] = useState(zone.description || "");
  const [zoneType, setZoneType] = useState<ZoneType>(zone.zone_type);
  const [vpcId, setVpcId] = useState(zone.vpc_id || "vpc-0a1b2c3d4e5f67890");
  const [vpcRegion, setVpcRegion] = useState(zone.vpc_region || "us-east-1");
  const [tags, setTags] = useState<TagItem[]>(zone.tags ? [...zone.tags] : []);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const validTags = tags.filter((t) => t.key.trim().length > 0);
      await onSave(zone.id, {
        description,
        zone_type: zoneType,
        vpc_id: zoneType === "Private" ? vpcId : "",
        vpc_region: zoneType === "Private" ? vpcRegion : "",
        tags: validTags,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update hosted zone");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-2xl max-w-lg w-full overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--aws-border-subtle)] flex items-center justify-between">
          <h2 className="text-[16px] font-bold">
            Edit hosted zone — {zone.domain_name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-lg text-[var(--aws-text-muted)] hover:text-[var(--aws-text)] cursor-pointer"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-[13px]">
          {error && (
            <div className="p-2.5 rounded border border-[#d91515] bg-[#d91515]/10 text-[#d91515] text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block font-semibold mb-1">Domain name</label>
            <input
              type="text"
              value={zone.domain_name}
              disabled
              className="w-full px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-surface-alt)] text-[var(--aws-text-muted)]"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1">Description - optional</label>
            <input
              type="text"
              maxLength={256}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Enter description"
              className="w-full px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
            />
          </div>

          <div>
            <label className="block font-semibold mb-1.5">Type</label>
            <div className="grid grid-cols-2 gap-2.5">
              {(["Public", "Private"] as ZoneType[]).map((typeOption) => (
                <label
                  key={typeOption}
                  className={`flex items-start gap-2 p-2.5 rounded border cursor-pointer ${
                    zoneType === typeOption
                      ? "border-[var(--aws-blue)] bg-[var(--aws-row-selected)]"
                      : "border-[var(--aws-border)]"
                  }`}
                >
                  <input
                    type="radio"
                    name="editZoneType"
                    checked={zoneType === typeOption}
                    onChange={() => setZoneType(typeOption)}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-semibold">{typeOption} hosted zone</div>
                    <div className="text-[11px] text-[var(--aws-text-secondary)]">
                      {typeOption === "Public"
                        ? "Routes internet traffic"
                        : "Routes VPC internal traffic"}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {zoneType === "Private" && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded bg-[var(--aws-surface-alt)] border border-[var(--aws-border-subtle)]">
              <div>
                <label className="block text-xs font-semibold mb-1">VPC Region</label>
                <select
                  value={vpcRegion}
                  onChange={(e) => setVpcRegion(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-xs"
                >
                  <option value="us-east-1">US East (N. Virginia) us-east-1</option>
                  <option value="us-west-2">US West (Oregon) us-west-2</option>
                  <option value="eu-west-1">Europe (Ireland) eu-west-1</option>
                  <option value="ap-south-1">Asia Pacific (Mumbai) ap-south-1</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">VPC ID</label>
                <input
                  type="text"
                  value={vpcId}
                  onChange={(e) => setVpcId(e.target.value)}
                  placeholder="vpc-0a1b2c3d4e5f67890"
                  className="w-full px-2.5 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-xs font-mono"
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold">Tags - optional</label>
              <button
                type="button"
                onClick={() => setTags([...tags, { key: "", value: "" }])}
                className="text-xs px-2.5 py-1 rounded border border-[var(--aws-border)] hover:bg-[var(--aws-row-hover)] font-semibold cursor-pointer"
              >
                Add tag
              </button>
            </div>
            {tags.length > 0 && (
              <div className="space-y-2 max-h-32 overflow-y-auto">
                {tags.map((tag, i) => (
                  <div key={i} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Key"
                      value={tag.key}
                      onChange={(e) => {
                        const copy = [...tags];
                        copy[i] = { ...copy[i], key: e.target.value };
                        setTags(copy);
                      }}
                      className="flex-1 px-2.5 py-1 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Value"
                      value={tag.value}
                      onChange={(e) => {
                        const copy = [...tags];
                        copy[i] = { ...copy[i], value: e.target.value };
                        setTags(copy);
                      }}
                      className="flex-1 px-2.5 py-1 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setTags(tags.filter((_, idx) => idx !== i))}
                      className="px-2 py-1 rounded border border-[var(--aws-border)] text-xs hover:bg-[var(--aws-row-hover)] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--aws-border-subtle)]">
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
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function EditHostedZoneModal({
  zone,
  onClose,
  onSave,
}: EditHostedZoneModalProps) {
  if (!zone) return null;
  return (
    <EditHostedZoneForm
      key={zone.id}
      zone={zone}
      onClose={onClose}
      onSave={onSave}
    />
  );
}

interface DeleteHostedZonesModalProps {
  zones: HostedZone[];
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function DeleteHostedZonesModal({
  zones,
  onClose,
  onConfirm,
}: DeleteHostedZonesModalProps) {
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  if (zones.length === 0) return null;

  const isConfirmed = confirmText.trim().toLowerCase() === "delete";

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmed) return;
    setDeleting(true);
    try {
      await onConfirm();
      setConfirmText("");
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-2xl max-w-md w-full overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--aws-border-subtle)] flex items-center justify-between">
          <h2 className="text-[16px] font-bold">
            Delete {zones.length === 1 ? "hosted zone" : `${zones.length} hosted zones`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-lg text-[var(--aws-text-muted)] hover:text-[var(--aws-text)] cursor-pointer"
          >
            ×
          </button>
        </div>

        <form onSubmit={handleConfirm} className="p-5 space-y-4 text-[13px]">
          <div className="p-3 rounded border border-[#d91515]/40 bg-[#d91515]/10 text-[var(--aws-text)]">
            <p className="font-semibold mb-1">
              Deleting {zones.length === 1 ? "this hosted zone" : "these hosted zones"} will permanently delete all associated DNS records.
            </p>
            <ul className="list-disc list-inside text-xs text-[var(--aws-text-secondary)] space-y-0.5 max-h-28 overflow-y-auto">
              {zones.map((z) => (
                <li key={z.id}>
                  <span className="font-semibold text-[var(--aws-text)]">
                    {z.domain_name}
                  </span>{" "}
                  ({z.id})
                </li>
              ))}
            </ul>
          </div>

          <div>
            <label className="block font-semibold mb-1">
              To confirm deletion, type <span className="font-mono">delete</span> below:
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="delete"
              autoFocus
              className="w-full px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded border border-[var(--aws-border)] font-semibold hover:bg-[var(--aws-row-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!isConfirmed || deleting}
              className="px-4 py-1.5 rounded font-bold bg-[#d91515] hover:bg-[#b51010] text-white disabled:opacity-45 cursor-pointer"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
