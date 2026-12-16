"use client";

import React from "react";
import { PersonDocumentProfile } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { Edit2, Trash2, FileText, ChevronRight, Lock } from "lucide-react";
import { motion } from "framer-motion";

interface PersonProfileCardProps {
  profile: PersonDocumentProfile;
  onSelect: (profile: PersonDocumentProfile) => void;
  onEdit: (profile: PersonDocumentProfile) => void;
  onDelete: (id: string) => void;
}

export function PersonProfileCard({
  profile,
  onSelect,
  onEdit,
  onDelete,
}: PersonProfileCardProps) {
  const firstLetter = (profile.personName || "P").charAt(0).toUpperCase();
  const uniqueCategories = Array.from(
    new Set(profile.documents.map((d) => d.categoryName))
  );

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      onClick={() => onSelect(profile)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(profile);
        }
      }}
      className="group relative rounded-2xl bg-white dark:bg-[#111111] border border-zinc-200/90 dark:border-[#222222] p-4 sm:p-5 shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition-all duration-200 cursor-pointer text-left"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center font-bold text-sm text-zinc-900 dark:text-zinc-100 shrink-0 select-none shadow-inner">
            {firstLetter}
          </div>

          <div className="min-w-0">
            <h3 className="font-semibold text-sm sm:text-base text-zinc-900 dark:text-zinc-100 truncate">
              {profile.personName}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1.5">
              <FileText className="w-3 h-3" />
              <span>
                {profile.documents.length}{" "}
                {profile.documents.length === 1 ? "document" : "documents"}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEdit(profile);
            }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title="Edit person profile"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(profile.id);
            }}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            title="Delete person profile"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Category Pills */}
      <div className="mt-3.5 flex flex-wrap gap-1.5">
        {uniqueCategories.map((catName) => (
          <Badge key={catName} variant="default" className="text-[11px] py-0.5">
            {catName}
          </Badge>
        ))}
      </div>

      {/* Encrypted Footer */}
      <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-[#1c1c1c] flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
        <span className="inline-flex items-center gap-1.5 font-mono-code text-[11px]">
          <Lock className="w-3 h-3 text-emerald-500 shrink-0" />
          <span>AES-GCM-256 + PBKDF2 (SHA-256)</span>
        </span>
        <span className="inline-flex items-center gap-1 text-zinc-700 dark:text-zinc-300 font-medium group-hover:translate-x-0.5 transition-transform">
          <span>Open Profile</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </span>
      </div>
    </motion.div>
  );
}
