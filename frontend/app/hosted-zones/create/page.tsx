"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AwsShell from "@/components/AwsShell";
import { zonesApi } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import type { TagItem, ZoneType } from "@/lib/types";

export default function CreateHostedZonePage() {
  const router = useRouter();
  const { addFlash } = useAuth();

  const [domainName, setDomainName] = useState("");
  const [description, setDescription] = useState("");
  const [zoneType, setZoneType] = useState<ZoneType>("Public");
  const [vpcRegion, setVpcRegion] = useState("us-east-1");
  const [vpcId, setVpcId] = useState("vpc-0a1b2c3d4e5f67890");
  const [tags, setTags] = useState<TagItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const validTags = tags.filter((t) => t.key.trim().length > 0);
      const created = await zonesApi.create({
        domain_name: domainName,
        zone_type: zoneType,
        description,
        vpc_id: zoneType === "Private" ? vpcId : "",
        vpc_region: zoneType === "Private" ? vpcRegion : "",
        tags: validTags,
      });
      addFlash({
        type: "success",
        title: `Hosted zone "${created.domain_name}" was successfully created.`,
        message: "Default NS and SOA records were created automatically.",
      });
      router.push(`/hosted-zones/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create hosted zone");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AwsShell
      breadcrumbs={[
        { label: "Route 53", href: "/hosted-zones" },
        { label: "Hosted zones", href: "/hosted-zones" },
        { label: "Create hosted zone" },
      ]}
    >
      <div className="max-w-3xl space-y-5">
        <div>
          <h1 className="text-[22px] font-bold">Create hosted zone</h1>
          <p className="text-[13px] text-[var(--aws-text-secondary)] mt-0.5">
            A hosted zone holds information about how you want Amazon Route 53 to route
            traffic for a domain and its subdomains.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 text-[13px]">
          {error && (
            <div className="p-3 rounded border border-[#d91515] bg-[#d91515]/10 text-[#d91515] text-xs font-medium">
              {error}
            </div>
          )}

          {/* Hosted zone configuration card */}
          <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--aws-border-subtle)]">
              <h2 className="text-[16px] font-bold">Hosted zone configuration</h2>
            </div>

            <div className="p-5 space-y-5">
              <div>
                <label className="block font-bold mb-1">Domain name</label>
                <p className="text-xs text-[var(--aws-text-secondary)] mb-1.5">
                  The name of the domain that you want to route traffic for (for example,
                  example.com).
                </p>
                <input
                  type="text"
                  required
                  value={domainName}
                  onChange={(e) => setDomainName(e.target.value)}
                  placeholder="example.com"
                  className="w-full max-w-md px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
                />
              </div>

              <div>
                <label className="block font-bold mb-1">Description - optional</label>
                <input
                  type="text"
                  maxLength={256}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Enter a description for this hosted zone"
                  className="w-full max-w-lg px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)]"
                />
                <div className="text-[11px] text-[var(--aws-text-muted)] mt-1">
                  Up to 256 characters.
                </div>
              </div>

              <div>
                <label className="block font-bold mb-2">Type</label>
                <div className="space-y-2.5 max-w-lg">
                  <label
                    className={`flex items-start gap-3 p-3.5 rounded border cursor-pointer ${
                      zoneType === "Public"
                        ? "border-[var(--aws-blue)] bg-[var(--aws-row-selected)]"
                        : "border-[var(--aws-border)]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="zoneType"
                      checked={zoneType === "Public"}
                      onChange={() => setZoneType("Public")}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-bold">Public hosted zone</div>
                      <div className="text-xs text-[var(--aws-text-secondary)]">
                        Determines how traffic is routed on the internet.
                      </div>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 p-3.5 rounded border cursor-pointer ${
                      zoneType === "Private"
                        ? "border-[var(--aws-blue)] bg-[var(--aws-row-selected)]"
                        : "border-[var(--aws-border)]"
                    }`}
                  >
                    <input
                      type="radio"
                      name="zoneType"
                      checked={zoneType === "Private"}
                      onChange={() => setZoneType("Private")}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-bold">Private hosted zone</div>
                      <div className="text-xs text-[var(--aws-text-secondary)]">
                        Determines how traffic is routed within an Amazon VPC.
                      </div>
                    </div>
                  </label>
                </div>
              </div>

              {zoneType === "Private" && (
                <div className="p-4 rounded border border-[var(--aws-border-subtle)] bg-[var(--aws-surface-alt)] space-y-3 max-w-lg">
                  <div className="font-bold">VPCs to associate with the hosted zone</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold mb-1">Region</label>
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
                      <label className="block text-xs font-bold mb-1">VPC ID</label>
                      <input
                        type="text"
                        value={vpcId}
                        onChange={(e) => setVpcId(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Tags Card */}
          <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--aws-border-subtle)] flex items-center justify-between">
              <div>
                <h2 className="text-[16px] font-bold">Tags - optional</h2>
                <p className="text-xs text-[var(--aws-text-secondary)]">
                  A tag is a label that you assign to an AWS resource.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTags([...tags, { key: "", value: "" }])}
                className="px-3 py-1 rounded border border-[var(--aws-border)] hover:bg-[var(--aws-row-hover)] font-semibold text-xs cursor-pointer"
              >
                Add tag
              </button>
            </div>
            {tags.length > 0 && (
              <div className="p-5 space-y-2.5">
                {tags.map((tag, i) => (
                  <div key={i} className="flex gap-2.5 max-w-lg">
                    <input
                      type="text"
                      placeholder="Key"
                      value={tag.key}
                      onChange={(e) => {
                        const copy = [...tags];
                        copy[i] = { ...copy[i], key: e.target.value };
                        setTags(copy);
                      }}
                      className="flex-1 px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-xs"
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
                      className="flex-1 px-3 py-1.5 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setTags(tags.filter((_, idx) => idx !== i))}
                      className="px-3 py-1.5 rounded border border-[var(--aws-border)] text-xs hover:bg-[var(--aws-row-hover)] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <Link
              href="/hosted-zones"
              className="px-4 py-1.5 rounded border border-[var(--aws-border)] font-semibold hover:bg-[var(--aws-row-hover)]"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-1.5 rounded font-bold bg-[#ec7211] hover:bg-[#dd6b10] text-white disabled:opacity-60 cursor-pointer"
            >
              {submitting ? "Creating..." : "Create hosted zone"}
            </button>
          </div>
        </form>
      </div>
    </AwsShell>
  );
}
