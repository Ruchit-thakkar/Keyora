"use client";

import React, { useState, useEffect } from "react";
import { DocumentEntryDraft, PersonDocumentProfile } from "@/types";
import { useDocuments } from "@/context/DocumentContext";
import { normalizeAndValidateUrl } from "@/lib/drive";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import {
  User,
  FileText,
  Link2,
  Plus,
  Trash2,
  X,
  AlertCircle,
  Tag,
} from "lucide-react";
import { motion } from "framer-motion";

interface CreatePersonModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingProfile?: PersonDocumentProfile | null;
}

export function CreatePersonModal({
  isOpen,
  onClose,
  editingProfile = null,
}: CreatePersonModalProps) {
  if (!isOpen) return null;

  return (
    <CreatePersonModalContent
      key={editingProfile?.id || "new-person"}
      onClose={onClose}
      editingProfile={editingProfile}
    />
  );
}

function CreatePersonModalContent({
  onClose,
  editingProfile,
}: {
  onClose: () => void;
  editingProfile: PersonDocumentProfile | null;
}) {
  const {
    categories,
    addCategory,
    createPersonProfile,
    updatePersonProfile,
    decryptProfileForEdit,
  } = useDocuments();

  const [personName, setPersonName] = useState(
    editingProfile ? editingProfile.personName : ""
  );
  const [entries, setEntries] = useState<DocumentEntryDraft[]>(() => {
    if (editingProfile) return [];
    const firstCat = categories[0];
    return [
      {
        categoryId: firstCat?.id || "",
        categoryName: firstCat?.name || "",
        details: "",
        driveLink: "",
      },
    ];
  });
  const [isLoadingEdit, setIsLoadingEdit] = useState(Boolean(editingProfile));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inline quick custom category creation
  const [showQuickCat, setShowQuickCat] = useState(false);
  const [quickCatName, setQuickCatName] = useState("");
  const [quickCatError, setQuickCatError] = useState<string | null>(null);
  const [isAddingCat, setIsAddingCat] = useState(false);

  useEffect(() => {
    if (!editingProfile) return;
    let active = true;

    void (async () => {
      const decryptedDrafts = await decryptProfileForEdit(editingProfile);
      if (!active) return;
      setEntries(
        decryptedDrafts.length > 0
          ? decryptedDrafts
          : [
              {
                categoryId: categories[0]?.id || "",
                categoryName: categories[0]?.name || "",
                details: "",
                driveLink: "",
              },
            ]
      );
      setIsLoadingEdit(false);
    })();

    return () => {
      active = false;
    };
  }, [editingProfile, categories, decryptProfileForEdit]);

  const handleAddEntryBlock = () => {
    const usedIds = new Set(entries.map((e) => e.categoryId));
    const nextCat =
      categories.find((c) => !usedIds.has(c.id)) || categories[0] || null;

    setEntries((prev) => [
      ...prev,
      {
        categoryId: nextCat?.id || "",
        categoryName: nextCat?.name || "",
        details: "",
        driveLink: "",
      },
    ]);
  };

  const handleRemoveEntryBlock = (index: number) => {
    if (entries.length <= 1) return;
    setEntries((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCategoryChange = (index: number, categoryId: string) => {
    const selected = categories.find((c) => c.id === categoryId);
    setEntries((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              categoryId,
              categoryName: selected?.name || item.categoryName,
            }
          : item
      )
    );
  };

  const handleFieldChange = (
    index: number,
    field: "details" | "driveLink",
    value: string
  ) => {
    setError(null);
    setEntries((prev) =>
      prev.map((item, idx) =>
        idx === index ? { ...item, [field]: value } : item
      )
    );
  };

  const handleQuickAddCategory = async () => {
    setQuickCatError(null);
    if (!quickCatName.trim()) {
      setQuickCatError("Enter a category name.");
      return;
    }
    setIsAddingCat(true);
    const res = await addCategory(quickCatName);
    setIsAddingCat(false);
    if (res.success && res.category) {
      const createdCat = res.category;
      setEntries((prev) =>
        prev.map((entry, idx) =>
          idx === prev.length - 1
            ? { ...entry, categoryId: createdCat.id, categoryName: createdCat.name }
            : entry
        )
      );
      setQuickCatName("");
      setShowQuickCat(false);
    } else {
      setQuickCatError(res.error || "Failed to add category.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!personName.trim()) {
      setError("Person name is required.");
      return;
    }

    if (entries.length === 0) {
      setError("Add at least one document entry.");
      return;
    }

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry.categoryId || !entry.categoryName) {
        setError(`Select a category for Document #${i + 1}.`);
        return;
      }
      if (!entry.details.trim()) {
        setError(
          `Enter document details or ID number for ${entry.categoryName} (Document #${i + 1}).`
        );
        return;
      }
      if (entry.driveLink && entry.driveLink.trim()) {
        const validUrl = normalizeAndValidateUrl(entry.driveLink);
        if (!validUrl) {
          setError(
            `Please enter a valid Google Drive URL for ${entry.categoryName} (Document #${i + 1}).`
          );
          return;
        }
      }
    }

    setIsSubmitting(true);
    let ok = false;

    if (editingProfile) {
      ok = await updatePersonProfile(editingProfile.id, personName, entries);
    } else {
      const created = await createPersonProfile(personName, entries);
      ok = Boolean(created);
    }

    setIsSubmitting(false);

    if (ok) {
      onClose();
    } else {
      setError("Unable to encrypt and save profile. Please try again.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-lg bg-white dark:bg-[#0e0e0e] border border-zinc-200 dark:border-[#242424] rounded-3xl p-6 shadow-2xl relative overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#ff0055] via-[#00e5ff] to-[#ffe600]" />

        <div className="flex items-center justify-between pb-3 mb-4 border-b border-zinc-100 dark:border-[#222222] shrink-0">
          <div>
            <h2 className="text-lg font-bold text-zinc-950 dark:text-white">
              {editingProfile ? "Edit Person Profile" : "Create a New Person"}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Document details & Drive links are AES-GCM-256 encrypted before storage.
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

        {isLoadingEdit ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3">
            <div className="w-6 h-6 rounded-full border-2 border-zinc-300 dark:border-zinc-700 border-t-zinc-950 dark:border-t-white animate-spin" />
            <p className="text-xs font-mono-code text-zinc-400">
              Decrypting profile documents...
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 overflow-y-auto pr-1 flex-1"
          >
            <Input
              label="Person Name *"
              placeholder="e.g. Alex Rivera"
              value={personName}
              onChange={(e) => {
                setPersonName(e.target.value);
                setError(null);
              }}
              required
              leftIcon={<User className="w-4 h-4" />}
            />

            {/* Quick Inline Category Creator */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Document Entries ({entries.length})
              </span>
              <button
                type="button"
                onClick={() => setShowQuickCat((prev) => !prev)}
                className="text-xs text-cyan-600 dark:text-cyan-400 hover:underline flex items-center gap-1"
              >
                <Tag className="w-3 h-3" />
                <span>{showQuickCat ? "Hide Category Form" : "+ New Category"}</span>
              </button>
            </div>

            {showQuickCat && (
              <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-[#121212] border border-zinc-200 dark:border-[#242424] space-y-2">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={quickCatName}
                    onChange={(e) => {
                      setQuickCatName(e.target.value);
                      setQuickCatError(null);
                    }}
                    placeholder="e.g. Driving License, Passport"
                    className="flex-1 rounded-xl bg-white dark:bg-[#0e0e0e] border border-zinc-200 dark:border-[#262626] px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-400"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleQuickAddCategory}
                    isLoading={isAddingCat}
                  >
                    Create
                  </Button>
                </div>
                {quickCatError && (
                  <p className="text-[11px] text-rose-500">{quickCatError}</p>
                )}
              </div>
            )}

            {/* Dynamic Document Entry Blocks */}
            <div className="space-y-3">
              {entries.map((entry, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-zinc-50/90 dark:bg-[#121212] border border-zinc-200/90 dark:border-[#242424] space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono-code font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Document #{idx + 1}
                    </span>
                    {entries.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveEntryBlock(idx)}
                        className="p-1 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors"
                        title="Remove document entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Category Dropdown */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Category *
                    </label>
                    <select
                      value={entry.categoryId}
                      onChange={(e) => handleCategoryChange(idx, e.target.value)}
                      required
                      className="w-full rounded-xl bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#262626] px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-400 focus:ring-1 focus:ring-zinc-900 dark:focus:ring-zinc-400"
                    >
                      {categories.length === 0 && (
                        <option value="">No categories available</option>
                      )}
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Document Details / ID Number */}
                  <Input
                    label="Document Details / ID Number *"
                    placeholder="e.g. 1234 5678 9012 or ID details"
                    value={entry.details}
                    onChange={(e) =>
                      handleFieldChange(idx, "details", e.target.value)
                    }
                    required
                    leftIcon={<FileText className="w-4 h-4" />}
                    className="font-mono-code"
                  />

                  {/* Google Drive Document Link (Optional) */}
                  <Input
                    label="Google Drive Document Link (Optional)"
                    placeholder="https://drive.google.com/file/d/.../view"
                    value={entry.driveLink || ""}
                    onChange={(e) =>
                      handleFieldChange(idx, "driveLink", e.target.value)
                    }
                    leftIcon={<Link2 className="w-4 h-4" />}
                  />
                </div>
              ))}
            </div>

            {/* + (Plus) Button to dynamically append another document block */}
            <button
              type="button"
              onClick={handleAddEntryBlock}
              disabled={categories.length === 0}
              className="w-full py-2.5 px-4 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-zinc-400 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <Plus className="w-4 h-4 text-cyan-500" />
              <span>Add Another Document</span>
            </button>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-zinc-100 dark:border-[#222222]">
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" isLoading={isSubmitting}>
                {editingProfile ? "Save Changes" : "Save Person Profile"}
              </Button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
