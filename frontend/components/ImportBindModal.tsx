"use client";

import React, { useState } from "react";

interface ImportBindModalProps {
  open: boolean;
  domainName: string;
  onClose: () => void;
  onImport: (payload: {
    zone_file_content: string;
    replace_existing: boolean;
  }) => Promise<void>;
}

export default function ImportBindModal({
  open,
  domainName,
  onClose,
  onImport,
}: ImportBindModalProps) {
  const [content, setContent] = useState("");
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const sampleZone = `$ORIGIN ${domainName}.
$TTL 300
@       IN  A     93.184.216.34
www     IN  CNAME ${domainName}.
api     60  IN  A     198.51.100.42
@       IN  MX    10 mail.${domainName}.
@       IN  TXT   "v=spf1 include:_spf.${domainName} ~all"`;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setContent(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      setError("Paste BIND zone file contents or upload a .zone file.");
      return;
    }
    setImporting(true);
    setError("");
    try {
      await onImport({
        zone_file_content: content,
        replace_existing: replaceExisting,
      });
      setContent("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to import zone file");
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-[var(--aws-surface)] border border-[var(--aws-border)] rounded-lg shadow-2xl max-w-2xl w-full overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--aws-border-subtle)] flex items-center justify-between">
          <h2 className="text-[16px] font-bold">
            Import zone file — {domainName}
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

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label className="text-xs px-3 py-1.5 rounded border border-[var(--aws-border)] hover:bg-[var(--aws-row-hover)] font-semibold cursor-pointer">
              Upload .zone / .txt file
              <input
                type="file"
                accept=".zone,.txt,.db"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={() => setContent(sampleZone)}
              className="text-xs text-[var(--aws-blue)] hover:underline cursor-pointer"
            >
              Load sample BIND records
            </button>
          </div>

          <div>
            <label className="block font-semibold mb-1">Zone file contents</label>
            <textarea
              rows={9}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={sampleZone}
              className="w-full px-3 py-2 rounded border border-[var(--aws-border)] bg-[var(--aws-input-bg)] font-mono text-xs"
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
            />
            <span>
              Replace existing custom records (keeps default NS and SOA records)
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--aws-border-subtle)]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded border border-[var(--aws-border)] font-semibold hover:bg-[var(--aws-row-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={importing}
              className="px-4 py-1.5 rounded font-bold bg-[#ec7211] hover:bg-[#dd6b10] text-white disabled:opacity-60 cursor-pointer"
            >
              {importing ? "Importing..." : "Import"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
