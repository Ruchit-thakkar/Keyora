"use client";

import React from "react";
import { Search, X, Plus, FolderCog } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface DocumentSearchProps {
  query: string;
  onChange: (q: string) => void;
  count: number;
  onManageCategories: () => void;
  onCreatePerson: () => void;
}

export function DocumentSearch({
  query,
  onChange,
  count,
  onManageCategories,
  onCreatePerson,
}: DocumentSearchProps) {
  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 w-full">
      <div className="relative flex-1">
        <Search className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Search people or document categories..."
          className="w-full rounded-2xl bg-white dark:bg-[#121212] border border-zinc-200 dark:border-[#222222] pl-10 pr-9 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-600 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-400 focus:ring-1 focus:ring-zinc-900 dark:focus:ring-zinc-400 transition-all shadow-2xs"
        />
        {query && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 flex-wrap">
        <span className="text-xs font-mono-code text-zinc-400 dark:text-zinc-500 mr-1">
          {count} {count === 1 ? "person" : "people"}
        </span>
        <Button
          size="sm"
          variant="outline"
          onClick={onManageCategories}
          className="rounded-xl"
        >
          <FolderCog className="w-3.5 h-3.5" />
          <span>Categories</span>
        </Button>
        <Button size="sm" onClick={onCreatePerson} className="rounded-xl">
          <Plus className="w-4 h-4 mr-0.5" />
          <span>Create a New Person</span>
        </Button>
      </div>
    </div>
  );
}
