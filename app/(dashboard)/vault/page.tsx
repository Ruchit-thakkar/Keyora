"use client";

import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useVault } from "@/context/VaultContext";
import { useDocuments } from "@/context/DocumentContext";
import { usePin } from "@/context/PinContext";
import { VaultCard } from "@/components/vault/VaultCard";
import { VaultSearch } from "@/components/vault/VaultSearch";
import { AddItemModal } from "@/components/vault/AddItemModal";
import { DocumentSearch } from "@/components/documents/DocumentSearch";
import { PersonProfileCard } from "@/components/documents/PersonProfileCard";
import { PersonProfileView } from "@/components/documents/PersonProfileView";
import { CreatePersonModal } from "@/components/documents/CreatePersonModal";
import { ManageCategoriesModal } from "@/components/documents/ManageCategoriesModal";
import { PinPad } from "@/components/security/PinPad";
import { Button } from "@/components/ui/Button";
import { VaultItem, PersonDocumentProfile } from "@/types";
import {
  Shield,
  Lock,
  ShieldAlert,
  KeyRound,
  FileText,
  Fingerprint,
  CheckCircle2,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

type VaultSection = "passwords" | "documents";

export default function VaultPage() {
  const {
    items,
    filteredItems,
    searchQuery,
    setSearchQuery,
    deleteItem,
    loading,
  } = useVault();
  const {
    profiles,
    filteredProfiles,
    searchQuery: docSearchQuery,
    setSearchQuery: setDocSearchQuery,
    deletePersonProfile,
    loading: docLoading,
  } = useDocuments();
  const {
    isUnlocked,
    verifyAndUnlock,
    isBiometricSupported,
    isDeviceRegistered,
    deviceUnlockLabel,
    unlockWithDevice,
    registerDeviceUnlock,
  } = usePin();

  const [activeTab, setActiveTab] = useState<VaultSection>("passwords");
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  // Device biometric / PIN unlock state
  const [isBioVerifying, setIsBioVerifying] = useState(false);
  const [bioNotice, setBioNotice] = useState<string | null>(null);
  const hasAutoPromptedRef = useRef(false);

  // Post-unlock opt-in enrollment banner state
  const [bioOptInDismissed, setBioOptInDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("keyora_bio_optin_dismissed") === "true";
  });
  const [isEnrollingBio, setIsEnrollingBio] = useState(false);
  const [enrollStatus, setEnrollStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Passwords modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<VaultItem | null>(null);

  // Documents modal & profile view state
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);
  const [isPersonModalOpen, setIsPersonModalOpen] = useState(false);
  const [editingProfile, setEditingProfile] = useState<PersonDocumentProfile | null>(
    null
  );
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) || null,
    [profiles, selectedProfileId]
  );

  const handleBiometricUnlock = useCallback(async () => {
    if (isBioVerifying) return;
    setBioNotice(null);
    setPinError(null);
    setIsBioVerifying(true);

    const res = await unlockWithDevice();
    setIsBioVerifying(false);

    if (!res.success && res.error) {
      setBioNotice(res.error);
    }
  }, [isBioVerifying, unlockWithDevice]);

  // Automatically trigger native device prompt when opening locked Vault on a registered device
  useEffect(() => {
    if (
      !isUnlocked &&
      isBiometricSupported &&
      isDeviceRegistered &&
      !hasAutoPromptedRef.current
    ) {
      hasAutoPromptedRef.current = true;
      const timer = setTimeout(() => {
        void handleBiometricUnlock();
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [isUnlocked, isBiometricSupported, isDeviceRegistered, handleBiometricUnlock]);

  const handleEnrollDeviceUnlock = async () => {
    setEnrollStatus(null);
    setIsEnrollingBio(true);
    const res = await registerDeviceUnlock();
    setIsEnrollingBio(false);

    if (res.success) {
      setEnrollStatus({
        type: "success",
        text: `Device unlock enabled (${deviceUnlockLabel}). Next time you open the Vault, you can unlock directly with your device.`,
      });
    } else {
      setEnrollStatus({
        type: "error",
        text: res.error || "Could not enable device unlock.",
      });
    }
  };

  const handleDismissOptIn = () => {
    setBioOptInDismissed(true);
    localStorage.setItem("keyora_bio_optin_dismissed", "true");
  };

  const handleUnlockSubmit = async (pin: string) => {
    setIsVerifying(true);
    setPinError(null);

    const success = await verifyAndUnlock(pin);
    setIsVerifying(false);

    if (!success) {
      setPinError("Incorrect PIN. Please try again.");
    }
  };

  const handleOpenEdit = (item: VaultItem) => {
    setEditingItem(item);
    setIsAddModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsAddModalOpen(false);
    setEditingItem(null);
  };

  // 1. PIN & Device Biometric Gatekeeper Screen (if vault is locked)
  if (!isUnlocked) {
    return (
      <div className="max-w-md mx-auto py-12 select-none">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="rounded-3xl bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#222222] p-6 sm:p-8 shadow-xl relative overflow-hidden text-center"
        >
          {/* Subtle Chromatic Top Line */}
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#ff0055] via-[#00e5ff] to-[#ffe600]" />

          <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 mx-auto flex items-center justify-center text-zinc-900 dark:text-white mb-3 shadow-inner">
            {isBioVerifying ? (
              <Fingerprint className="w-6 h-6 text-amber-400 animate-pulse" />
            ) : (
              <Lock className="w-6 h-6 text-cyan-400" />
            )}
          </div>

          {isBiometricSupported && isDeviceRegistered && (
            <div className="mb-5 space-y-2.5">
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={handleBiometricUnlock}
                isLoading={isBioVerifying}
                className="w-full rounded-xl font-semibold"
              >
                <Fingerprint className="w-4 h-4 text-amber-500" />
                <span>
                  {isBioVerifying
                    ? "Awaiting Device Verification..."
                    : `Unlock with ${deviceUnlockLabel}`}
                </span>
              </Button>

              {bioNotice && (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed px-2">
                  {bioNotice}
                </p>
              )}

              <div className="flex items-center gap-3 pt-1">
                <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                <span className="text-[10px] font-mono-code uppercase tracking-wider text-zinc-400">
                  or enter 4-digit PIN
                </span>
                <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
              </div>
            </div>
          )}

          <PinPad
            title="Unlock Keyora Vault"
            subtitle="Enter your 4-digit PIN to decrypt your stored credentials & documents."
            error={pinError}
            clearError={() => setPinError(null)}
            onComplete={handleUnlockSubmit}
            disabled={isVerifying || isBioVerifying}
          />
        </motion.div>
      </div>
    );
  }

  // 2. Unlocked Vault View
  return (
    <div className="space-y-6 max-w-4xl mx-auto select-none">
      {/* Header & Stats */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
              Encrypted Vault
            </h1>
            <span className="text-[10px] font-mono-code font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              AES-GCM-256 + PBKDF2 (SHA-256)
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Decrypted in memory with your client-side master key.
          </p>
        </div>

        {/* Vault Section Switcher (Passwords / Documents) */}
        <div className="inline-flex p-1 rounded-2xl bg-zinc-100 dark:bg-[#111111] border border-zinc-200 dark:border-[#222222] self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setActiveTab("passwords");
              setSelectedProfileId(null);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeTab === "passwords"
                ? "bg-white dark:bg-zinc-900 text-zinc-950 dark:text-white shadow-xs border border-zinc-200/80 dark:border-zinc-800"
                : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Passwords</span>
            <span className="font-mono-code px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] text-zinc-600 dark:text-zinc-400">
              {items.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("documents")}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
              activeTab === "documents"
                ? "bg-white dark:bg-zinc-900 text-zinc-950 dark:text-white shadow-xs border border-zinc-200/80 dark:border-zinc-800"
                : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-cyan-500" />
            <span>Documents</span>
            <span className="font-mono-code px-1.5 py-0.2 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] text-zinc-600 dark:text-zinc-400">
              {profiles.length}
            </span>
          </button>
        </div>
      </div>

      {/* Opt-in Device Biometric / PIN Unlock Banner (shown once until enrolled or dismissed) */}
      {isBiometricSupported && !isDeviceRegistered && !bioOptInDismissed && (
        <div className="rounded-2xl bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#222222] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-xl bg-amber-400/10 text-amber-500 border border-amber-400/20 shrink-0">
              <Fingerprint className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Enable Quick Unlock on This Device
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Link your device&apos;s native {deviceUnlockLabel} via WebAuthn to unlock your Vault faster.
              </p>
              {enrollStatus?.type === "error" && (
                <p className="text-[11px] text-rose-500 pt-1">{enrollStatus.text}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={handleDismissOptIn}
              className="text-xs"
            >
              Not now
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleEnrollDeviceUnlock}
              isLoading={isEnrollingBio}
              className="rounded-xl text-xs"
            >
              Enable Device Unlock
            </Button>
          </div>
        </div>
      )}

      {enrollStatus?.type === "success" && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3.5 text-xs text-emerald-500 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{enrollStatus.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setEnrollStatus(null)}
            className="p-1 rounded-lg hover:bg-emerald-500/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {activeTab === "passwords" ? (
        <>
          {/* Search Bar & Add Button */}
          <div className="p-2 sm:p-3 rounded-2xl bg-zinc-50/80 dark:bg-[#0c0c0c]/80 border border-zinc-200/80 dark:border-[#202020]">
            <VaultSearch
              query={searchQuery}
              onChange={setSearchQuery}
              count={filteredItems.length}
              onAddNew={() => {
                setEditingItem(null);
                setIsAddModalOpen(true);
              }}
            />
          </div>

          {/* Vault Items List */}
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center space-y-3">
              <div className="w-7 h-7 rounded-full border-2 border-zinc-300 dark:border-zinc-700 border-t-zinc-950 dark:border-t-white animate-spin" />
              <p className="text-xs font-mono-code text-zinc-400">
                Decrypting vault entries...
              </p>
            </div>
          ) : filteredItems.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <AnimatePresence>
                {filteredItems.map((item) => (
                  <VaultCard
                    key={item.id}
                    item={item}
                    onEdit={handleOpenEdit}
                    onDelete={deleteItem}
                  />
                ))}
              </AnimatePresence>
            </div>
          ) : (
            /* Empty State */
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-3xl border border-dashed border-zinc-200 dark:border-zinc-800 p-10 text-center space-y-4 my-6"
            >
              <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center mx-auto text-zinc-400">
                {searchQuery ? (
                  <ShieldAlert className="w-6 h-6" />
                ) : (
                  <Shield className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                  {searchQuery ? "No matching passwords found" : "Your vault is empty"}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                  {searchQuery
                    ? `No credentials found matching "${searchQuery}". Try a different search term.`
                    : "Generate strong passwords from the generator or add existing credentials manually."}
                </p>
              </div>
              {!searchQuery && (
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem(null);
                      setIsAddModalOpen(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
                  >
                    Add Your First Password
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </>
      ) : selectedProfile ? (
        <PersonProfileView
          profile={selectedProfile}
          onBack={() => setSelectedProfileId(null)}
          onEdit={(profile) => {
            setEditingProfile(profile);
            setIsPersonModalOpen(true);
          }}
          onDelete={async (profileId) => {
            const deleted = await deletePersonProfile(profileId);
            if (deleted) {
              setSelectedProfileId(null);
            }
          }}
        />
      ) : (
        <>
          {/* Documents Search & Actions */}
          <div className="p-2 sm:p-3 rounded-2xl bg-zinc-50/80 dark:bg-[#0c0c0c]/80 border border-zinc-200/80 dark:border-[#202020]">
            <DocumentSearch
              query={docSearchQuery}
              onChange={setDocSearchQuery}
              count={filteredProfiles.length}
              onManageCategories={() => setIsCategoriesModalOpen(true)}
              onCreatePerson={() => {
                setEditingProfile(null);
                setIsPersonModalOpen(true);
              }}
            />
          </div>

          {/* Person Document Profiles List */}
          {docLoading ? (
            <div className="py-16 flex flex-col items-center justify-center space-y-3">
              <div className="w-7 h-7 rounded-full border-2 border-zinc-300 dark:border-zinc-700 border-t-zinc-950 dark:border-t-white animate-spin" />
              <p className="text-xs font-mono-code text-zinc-400">
                Loading encrypted document profiles...
              </p>
            </div>
          ) : filteredProfiles.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <AnimatePresence>
                {filteredProfiles.map((profile) => (
                  <PersonProfileCard
                    key={profile.id}
                    profile={profile}
                    onSelect={(p) => setSelectedProfileId(p.id)}
                    onEdit={(p) => {
                      setEditingProfile(p);
                      setIsPersonModalOpen(true);
                    }}
                    onDelete={async (id) => {
                      await deletePersonProfile(id);
                      if (selectedProfileId === id) {
                        setSelectedProfileId(null);
                      }
                    }}
                  />
                ))}
              </AnimatePresence>
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="rounded-3xl border border-dashed border-zinc-200 dark:border-zinc-800 p-10 text-center space-y-4 my-6"
            >
              <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center mx-auto text-zinc-400">
                {docSearchQuery ? (
                  <ShieldAlert className="w-6 h-6" />
                ) : (
                  <FileText className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1">
                <h3 className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                  {docSearchQuery
                    ? "No matching profiles found"
                    : "No document profiles yet"}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                  {docSearchQuery
                    ? `No person profiles found matching "${docSearchQuery}". Try another name or category.`
                    : "Create a person profile to store encrypted Aadhaar, PAN, Voter ID, custom documents, and Google Drive links."}
                </p>
              </div>
              {!docSearchQuery && (
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProfile(null);
                      setIsPersonModalOpen(true);
                    }}
                    className="px-4 py-2 rounded-xl bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors"
                  >
                    Create a New Person
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </>
      )}

      {/* Add / Edit Credential Modal */}
      <AddItemModal
        isOpen={isAddModalOpen}
        onClose={handleCloseModal}
        editingItem={editingItem}
      />

      {/* Create / Edit Person Document Profile Modal */}
      <CreatePersonModal
        isOpen={isPersonModalOpen}
        onClose={() => {
          setIsPersonModalOpen(false);
          setEditingProfile(null);
        }}
        editingProfile={editingProfile}
      />

      {/* Manage Document Categories Modal */}
      <ManageCategoriesModal
        isOpen={isCategoriesModalOpen}
        onClose={() => setIsCategoriesModalOpen(false)}
      />
    </div>
  );
}
