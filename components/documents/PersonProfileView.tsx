"use client";

import React, { useState, useEffect, useMemo } from "react";
import { EncryptedDocumentEntry, PersonDocumentProfile } from "@/types";
import { useDocuments } from "@/context/DocumentContext";
import { copyToClipboard } from "@/lib/utils";
import { openDocumentLink, triggerDocumentDownload } from "@/lib/drive";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import {
  ArrowLeft,
  Edit2,
  Trash2,
  Eye,
  EyeOff,
  Copy,
  Check,
  Lock,
  ExternalLink,
  Download,
  FileText,
  AlertCircle,
} from "lucide-react";
import { motion } from "framer-motion";

interface DocumentEntryCardProps {
  entry: EncryptedDocumentEntry;
  personName: string;
}

function DocumentEntryCard({ entry, personName }: DocumentEntryCardProps) {
  const { decryptValue } = useDocuments();

  const [revealedText, setRevealedText] = useState<string | null>(null);
  const [revealCountdown, setRevealCountdown] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const hasDriveLink = Boolean(entry.driveLink && entry.driveLinkIv);

  // Auto-hide revealed document details after 20 seconds (matches VaultCard behavior)
  useEffect(() => {
    if (revealedText === null) return;

    const interval = setInterval(() => {
      setRevealCountdown((prev) => (prev !== null && prev > 1 ? prev - 1 : null));
    }, 1000);

    const timer = setTimeout(() => {
      setRevealedText(null);
      setRevealCountdown(null);
    }, 20000);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [revealedText]);

  const handleToggleReveal = async () => {
    setActionError(null);
    if (revealedText !== null) {
      setRevealedText(null);
      setRevealCountdown(null);
      return;
    }

    const decrypted = await decryptValue(entry.details, entry.detailsIv);
    if (decrypted === null) {
      setActionError("Unable to decrypt document details.");
      return;
    }
    setRevealCountdown(20);
    setRevealedText(decrypted);
  };

  const handleCopyDetails = async () => {
    setActionError(null);
    const plaintext =
      revealedText !== null
        ? revealedText
        : await decryptValue(entry.details, entry.detailsIv);

    if (!plaintext) {
      setActionError("Unable to decrypt and copy document details.");
      return;
    }

    const success = await copyToClipboard(plaintext, 45);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleOpenDrive = async () => {
    if (!entry.driveLink || !entry.driveLinkIv) return;
    setActionError(null);
    const decryptedUrl = await decryptValue(entry.driveLink, entry.driveLinkIv);
    if (!decryptedUrl) {
      setActionError("Unable to decrypt Google Drive link.");
      return;
    }
    const opened = openDocumentLink(decryptedUrl);
    if (!opened) {
      setActionError("Invalid or unsupported document URL.");
    }
  };

  const handleDownloadDrive = async () => {
    if (!entry.driveLink || !entry.driveLinkIv) return;
    setActionError(null);
    const decryptedUrl = await decryptValue(entry.driveLink, entry.driveLinkIv);
    if (!decryptedUrl) {
      setActionError("Unable to decrypt Google Drive link.");
      return;
    }
    const safeFilename = `${personName}-${entry.categoryName}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    const triggered = triggerDocumentDownload(decryptedUrl, safeFilename);
    if (!triggered) {
      setActionError("Invalid or unsupported document URL.");
    }
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl bg-white dark:bg-[#111111] border border-zinc-200/90 dark:border-[#222222] p-4 sm:p-5 shadow-xs space-y-3.5"
    >
      {/* Masked Details & Show/Copy Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Lock className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          <span className="font-mono-code text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 select-all break-all">
            {revealedText !== null ? revealedText : "••••••••••••••••"}
          </span>
          {revealCountdown !== null && (
            <span className="text-[10px] text-amber-500 font-mono-code px-1.5 py-0.5 rounded bg-amber-500/10 shrink-0">
              {revealCountdown}s
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
          <button
            type="button"
            onClick={handleToggleReveal}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title={revealedText !== null ? "Hide details" : "Show details"}
          >
            {revealedText !== null ? (
              <EyeOff className="w-4 h-4 text-amber-500" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyDetails}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-all active:scale-95 shadow-2xs"
            title="Copy document details"
          >
            {copied ? (
              <>
                <Check className="w-3 h-3 text-emerald-400 dark:text-emerald-600" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Google Drive Link Actions (only if a link was saved; decrypted on click) */}
      {hasDriveLink && (
        <div className="pt-3 border-t border-zinc-100 dark:border-[#1c1c1c] flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-mono-code text-zinc-500 dark:text-zinc-400">
            Encrypted Drive Link Attached
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleOpenDrive}
              className="rounded-lg h-8 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Document</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={handleDownloadDrive}
              className="rounded-lg h-8 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Document</span>
            </Button>
          </div>
        </div>
      )}

      {actionError && (
        <p className="text-xs text-rose-500 flex items-center gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{actionError}</span>
        </p>
      )}
    </motion.div>
  );
}

interface PersonProfileViewProps {
  profile: PersonDocumentProfile;
  onBack: () => void;
  onEdit: (profile: PersonDocumentProfile) => void;
  onDelete: (profileId: string) => Promise<void>;
}

export function PersonProfileView({
  profile,
  onBack,
  onEdit,
  onDelete,
}: PersonProfileViewProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  const groupedByCategory = useMemo(() => {
    const groups = new Map<string, EncryptedDocumentEntry[]>();
    for (const docItem of profile.documents) {
      const cat = docItem.categoryName || "Other";
      const existing = groups.get(cat) || [];
      existing.push(docItem);
      groups.set(cat, existing);
    }
    return Array.from(groups.entries());
  }, [profile.documents]);

  const firstLetter = (profile.personName || "P").charAt(0).toUpperCase();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Navigation & Profile Header */}
      <div className="rounded-3xl bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#222222] p-5 sm:p-6 shadow-sm relative overflow-hidden space-y-4">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#ff0055] via-[#00e5ff] to-[#ffe600]" />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Documents</span>
          </button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onEdit(profile)}
              className="rounded-xl"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </Button>

            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() => onDelete(profile.id)}
                  className="rounded-xl"
                >
                  Confirm Delete
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmDelete(true)}
                className="text-rose-500 hover:text-rose-600 hover:bg-rose-500/10 rounded-xl"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </Button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center font-bold text-base text-zinc-900 dark:text-white shrink-0 shadow-inner">
            {firstLetter}
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-zinc-950 dark:text-white truncate">
              {profile.personName}
            </h2>
            <div className="flex items-center gap-2 mt-1">
              <Badge variant="cmyk">
                <FileText className="w-3 h-3" />
                <span>
                  {profile.documents.length}{" "}
                  {profile.documents.length === 1 ? "Document" : "Documents"}
                </span>
              </Badge>
              <span className="text-[11px] font-mono-code text-zinc-400">
                AES-GCM-256 + PBKDF2 (SHA-256)
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Document Cards Grouped by Category */}
      <div className="space-y-5">
        {groupedByCategory.map(([categoryName, categoryDocs]) => (
          <div key={categoryName} className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-mono-code font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-400">
                {categoryName}
              </h3>
              <span className="text-[11px] font-mono-code text-zinc-400">
                {categoryDocs.length}{" "}
                {categoryDocs.length === 1 ? "entry" : "entries"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {categoryDocs.map((entry) => (
                <DocumentEntryCard
                  key={entry.id}
                  entry={entry}
                  personName={profile.personName}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
