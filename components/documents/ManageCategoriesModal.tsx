"use client";

import React, { useState } from "react";
import { useDocuments } from "@/context/DocumentContext";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { X, Plus, Trash2, Tag, AlertCircle } from "lucide-react";
import { motion } from "framer-motion";

interface ManageCategoriesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ManageCategoriesModal({
  isOpen,
  onClose,
}: ManageCategoriesModalProps) {
  const { categories, addCategory, deleteCategory } = useDocuments();
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!newName.trim()) {
      setError("Please enter a category name.");
      return;
    }

    setIsSubmitting(true);
    const res = await addCategory(newName);
    setIsSubmitting(false);

    if (res.success) {
      setNewName("");
    } else {
      setError(res.error || "Could not add category.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md bg-white dark:bg-[#0e0e0e] border border-zinc-200 dark:border-[#242424] rounded-3xl p-6 shadow-2xl relative overflow-hidden"
      >
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#ff0055] via-[#00e5ff] to-[#ffe600]" />

        <div className="flex items-center justify-between pb-3 mb-4 border-b border-zinc-100 dark:border-[#222222]">
          <div>
            <h2 className="text-lg font-bold text-zinc-950 dark:text-white">
              Document Categories
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Manage default and custom categories in your vault.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="space-y-3 mb-5">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="Add Custom Category"
                placeholder="e.g. Driving License, Passport"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setError(null);
                }}
                leftIcon={<Tag className="w-4 h-4" />}
              />
            </div>
            <Button
              type="submit"
              size="md"
              isLoading={isSubmitting}
              className="shrink-0 h-[42px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </Button>
          </div>
          {error && (
            <p className="text-xs text-rose-500 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{error}</span>
            </p>
          )}
        </form>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {categories.length === 0 ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 text-center py-6">
              No categories configured yet. Add one above.
            </p>
          ) : (
            categories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200/80 dark:border-[#222222]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {cat.name}
                  </span>
                  {cat.isDefault && <Badge variant="cmyk">Default</Badge>}
                </div>
                <button
                  type="button"
                  onClick={() => deleteCategory(cat.id)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
                  title={`Remove ${cat.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex justify-end pt-4 mt-4 border-t border-zinc-100 dark:border-[#222222]">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </motion.div>
    </div>
  );
}
