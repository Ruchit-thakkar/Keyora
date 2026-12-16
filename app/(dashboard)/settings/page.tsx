"use client";

import React, { useState, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { usePin } from "@/context/PinContext";
import { useVault } from "@/context/VaultContext";
import { Button } from "@/components/ui/Button";
import { PinPad } from "@/components/security/PinPad";
import { TwoLayerAuthModal } from "@/components/security/TwoLayerAuthModal";
import {
  Sun,
  Moon,
  Key,
  Lock,
  LogOut,
  ShieldCheck,
  User,
  Database,
  CheckCircle2,
  X,
  Mail,
  Plus,
  Trash2,
  Download,
  Upload,
  Fingerprint,
  HardDriveDownload,
  ShieldAlert,
  AlertCircle,
  Share2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function SettingsPage() {
  const {
    user,
    effectiveUid,
    isBackupUser,
    primaryEmail,
    backupEmails,
    addBackupEmail,
    removeBackupEmail,
    logout,
    isDemoMode,
  } = useAuth();
  const { theme, setTheme } = useTheme();
  const {
    isUnlocked,
    lockVault,
    changePin,
    isBiometricSupported,
    isDeviceRegistered,
    deviceUnlockLabel,
    registerDeviceUnlock,
    unregisterDeviceUnlock,
  } = usePin();
  const { exportVault, importVault } = useVault();

  // Device Biometric / PIN Unlock state
  const [deviceUnlockLoading, setDeviceUnlockLoading] = useState(false);
  const [deviceUnlockFeedback, setDeviceUnlockFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Change PIN state
  const [isChangePinOpen, setIsChangePinOpen] = useState(false);
  const [pinStep, setPinStep] = useState<"old" | "new" | "confirm">("old");
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState(false);

  // Multi-Email Backup Access state
  const [newBackupEmail, setNewBackupEmail] = useState("");
  const [backupLoading, setBackupLoading] = useState(false);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [backupSuccess, setBackupSuccess] = useState<string | null>(null);

  // Secure Local Export / Import state
  const [twoLayerAction, setTwoLayerAction] = useState<"export" | "import" | null>(null);
  const [pendingImportContent, setPendingImportContent] = useState<string | null>(null);
  const [importStatusMessage, setImportStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleOpenChangePin = () => {
    setIsChangePinOpen(true);
    setPinStep("old");
    setOldPin("");
    setNewPin("");
    setPinError(null);
    setPinSuccess(false);
  };

  const handleOldPinSubmit = (pin: string) => {
    setOldPin(pin);
    setPinStep("new");
    setPinError(null);
  };

  const handleNewPinSubmit = (pin: string) => {
    setNewPin(pin);
    setPinStep("confirm");
    setPinError(null);
  };

  const handleConfirmPinSubmit = async (confirmPin: string) => {
    if (confirmPin !== newPin) {
      setPinError("New PINs do not match. Please retry.");
      return;
    }

    const res = await changePin(oldPin, newPin);
    if (res.success) {
      setPinSuccess(true);
      setTimeout(() => {
        setIsChangePinOpen(false);
      }, 1500);
    } else {
      setPinError(res.error || "Failed to update PIN. Verify your old PIN.");
      setPinStep("old");
    }
  };

  const handleToggleDeviceUnlock = async () => {
    setDeviceUnlockFeedback(null);

    if (isDeviceRegistered) {
      unregisterDeviceUnlock();
      setDeviceUnlockFeedback({
        type: "success",
        text: "Device biometric / PIN unlock has been disabled on this device. Your 4-digit Master PIN remains active.",
      });
      return;
    }

    setDeviceUnlockLoading(true);
    const res = await registerDeviceUnlock();
    setDeviceUnlockLoading(false);

    if (res.success) {
      setDeviceUnlockFeedback({
        type: "success",
        text: `This device is now linked (${deviceUnlockLabel}). You can unlock the Vault directly via your OS prompt.`,
      });
    } else {
      setDeviceUnlockFeedback({
        type: "error",
        text: res.error || "Could not register this device.",
      });
    }
  };

  // Multi-Email Backup Access: Add secondary email
  const handleAddBackupEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBackupEmail.trim()) return;

    setBackupError(null);
    setBackupSuccess(null);
    setBackupLoading(true);

    const res = await addBackupEmail(newBackupEmail.trim());
    setBackupLoading(false);

    if (res.success) {
      setBackupSuccess(`Successfully linked backup email "${newBackupEmail.trim()}".`);
      setNewBackupEmail("");
      setTimeout(() => setBackupSuccess(null), 4000);
    } else {
      setBackupError(res.error || "Failed to link backup email.");
    }
  };

  // Multi-Email Backup Access: Remove secondary email
  const handleRemoveBackupEmail = async (emailToRemove: string) => {
    setBackupError(null);
    setBackupSuccess(null);
    const res = await removeBackupEmail(emailToRemove);
    if (res.success) {
      setBackupSuccess(`Unlinked backup email "${emailToRemove}".`);
      setTimeout(() => setBackupSuccess(null), 3000);
    } else {
      setBackupError(res.error || "Failed to remove backup email.");
    }
  };

  // Secure Local Export: Start Two-Layer Verification
  const handleInitiateExport = () => {
    setImportStatusMessage(null);
    setTwoLayerAction("export");
  };

  // Secure Local Import: Select file first
  const handleInitiateImportClick = () => {
    setImportStatusMessage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setPendingImportContent(content);
        setTwoLayerAction("import");
      }
    };
    reader.onerror = () => {
      setImportStatusMessage({
        type: "error",
        text: "Could not read selected file from your device.",
      });
    };
    reader.readAsText(file);
  };

  // Execution after Two-Layer Authentication passes (Step 1 Master PIN + Step 2 Native Fingerprint)
  const handleTwoLayerVerified = async (masterPin: string) => {
    if (twoLayerAction === "export") {
      const res = await exportVault(masterPin);
      if (res.success) {
        setImportStatusMessage({
          type: "success",
          text: "Vault exported locally as an encrypted .keyora package. Download complete.",
        });
      } else {
        setImportStatusMessage({
          type: "error",
          text: res.error || "Failed to export vault backup.",
        });
      }
    } else if (twoLayerAction === "import" && pendingImportContent) {
      const res = await importVault(pendingImportContent, masterPin);
      if (res.success) {
        setImportStatusMessage({
          type: "success",
          text: `Vault restored successfully! ${res.count || 0} credential records imported.`,
        });
        setPendingImportContent(null);
      } else {
        setImportStatusMessage({
          type: "error",
          text: res.error || "Failed to decrypt and restore backup file.",
        });
      }
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto select-none">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
          Settings & Security
        </h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Manage interface theme, security PIN, multi-email backup access, and local vault backups.
        </p>
      </div>

      {/* Backup User Banner */}
      {isBackupUser && (
        <div className="rounded-2xl p-4 bg-amber-400/10 border border-amber-400/30 text-xs space-y-1">
          <div className="flex items-center gap-2 font-bold text-amber-500">
            <Share2 className="w-4 h-4 shrink-0" />
            <span>Authorized Backup Access Mode</span>
          </div>
          <p className="text-zinc-600 dark:text-zinc-300 leading-relaxed">
            You are signed in via linked backup email{" "}
            <span className="font-mono-code font-semibold text-zinc-900 dark:text-white">
              {user?.email}
            </span>
            . You have access to primary account data (
            <span className="font-mono-code font-semibold text-zinc-900 dark:text-white">
              {primaryEmail || "Primary Vault"}
            </span>
            ) authenticated via the primary Master PIN. Secondary accounts cannot modify backup mappings or change the Master PIN.
          </p>
        </div>
      )}

      {/* 1. Theme Configuration */}
      <div className="rounded-3xl bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#222222] p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-sm font-bold text-zinc-900 dark:text-white uppercase tracking-wider font-mono-code text-[11px]">
          Appearance Theme
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`flex items-center gap-3 p-4 rounded-2xl border transition-all text-left ${
              theme === "dark"
                ? "bg-zinc-950 text-white border-zinc-950 dark:border-white shadow-sm ring-1 ring-white/20"
                : "bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
            }`}
          >
            <div className="p-2 rounded-xl bg-black text-white border border-zinc-800">
              <Moon className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-semibold">Dark Mode</p>
              <p className="text-[11px] opacity-70">Pitch black security aesthetic</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`flex items-center gap-3 p-4 rounded-2xl border transition-all text-left ${
              theme === "light"
                ? "bg-white text-zinc-950 border-zinc-950 shadow-sm ring-1 ring-zinc-950/20"
                : "bg-zinc-50 dark:bg-zinc-900/60 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
            }`}
          >
            <div className="p-2 rounded-xl bg-zinc-200 text-zinc-900 border border-zinc-300">
              <Sun className="w-4 h-4 text-amber-500" />
            </div>
            <div>
              <p className="text-sm font-semibold">Light Mode</p>
              <p className="text-[11px] opacity-70">Clean high-contrast layout</p>
            </div>
          </button>
        </div>
      </div>

      {/* 2. Security PIN & Vault Lock */}
      <div className="rounded-3xl bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#222222] p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-sm font-bold text-zinc-900 dark:text-white uppercase tracking-wider font-mono-code text-[11px]">
          Vault Protection & PIN
        </h2>

        <div className="space-y-3">
          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800/80">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                <Key className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  4-Digit Security Master PIN
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Secures client encryption keys and authorization unlocks
                </p>
              </div>
            </div>
            {!isBackupUser && (
              <Button size="sm" variant="outline" onClick={handleOpenChangePin}>
                Change PIN
              </Button>
            )}
          </div>

          <div className="flex items-center justify-between p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800/80">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Session Lock Status
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {isUnlocked ? "Vault is currently unlocked" : "Vault is locked"}
                </p>
              </div>
            </div>
            {isUnlocked && (
              <Button size="sm" variant="outline" onClick={lockVault}>
                Lock Now
              </Button>
            )}
          </div>

          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800/80 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-amber-500">
                  <Fingerprint className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Device Biometric & PIN Unlock
                    </p>
                    <span className="text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-500 border border-cyan-500/20">
                      WebAuthn
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {!isBiometricSupported
                      ? "Unavailable in this browser or non-HTTPS context"
                      : isDeviceRegistered
                      ? `Linked on this device (${deviceUnlockLabel})`
                      : `Use native ${deviceUnlockLabel} to unlock the Vault`}
                  </p>
                </div>
              </div>

              {isBiometricSupported && (
                <Button
                  size="sm"
                  variant={isDeviceRegistered ? "outline" : "primary"}
                  onClick={handleToggleDeviceUnlock}
                  isLoading={deviceUnlockLoading}
                  className="shrink-0 self-end sm:self-center"
                >
                  {isDeviceRegistered ? "Disable" : "Enable Device Unlock"}
                </Button>
              )}
            </div>

            {deviceUnlockFeedback && (
              <div
                className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                  deviceUnlockFeedback.type === "success"
                    ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-500"
                    : "bg-rose-500/10 border border-rose-500/20 text-rose-500"
                }`}
              >
                {deviceUnlockFeedback.type === "success" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{deviceUnlockFeedback.text}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. MULTI-EMAIL BACKUP ACCESS (NO CLOUD SYNC) */}
      <div className="rounded-3xl bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#222222] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white uppercase tracking-wider font-mono-code text-[11px]">
                Multi-Email Backup Access
              </h2>
              <span className="text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-full bg-amber-400/10 text-amber-500 border border-amber-400/20">
                No Cloud Sync
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Link secondary Google email addresses to recover vault access. Backup logins map directly to your primary data record and require your existing Master PIN.
            </p>
          </div>
        </div>

        {/* Feedback alerts */}
        {backupError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{backupError}</span>
          </div>
        )}

        {backupSuccess && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-500 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{backupSuccess}</span>
          </div>
        )}

        {/* Add Backup Form (disabled for secondary accounts) */}
        {!isBackupUser ? (
          <form onSubmit={handleAddBackupEmail} className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-400">
                <Mail className="w-4 h-4" />
              </div>
              <input
                type="email"
                value={newBackupEmail}
                onChange={(e) => setNewBackupEmail(e.target.value)}
                placeholder="secondary.google.account@gmail.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 text-xs text-zinc-900 dark:text-white placeholder-zinc-500 dark:placeholder-zinc-400 focus:outline-none focus:ring-2 focus:ring-amber-400/50 transition-all"
                disabled={backupLoading}
              />
            </div>
            <button
              type="submit"
              disabled={!newBackupEmail.trim() || backupLoading}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 active:scale-[0.98] text-black text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{backupLoading ? "Linking..." : "Add Backup"}</span>
            </button>
          </form>
        ) : (
          <p className="text-xs text-zinc-500 italic">
            Backup email management is disabled when logged in as a secondary account.
          </p>
        )}

        {/* Linked Backup Emails List */}
        <div className="space-y-2 pt-1">
          <p className="text-[11px] font-mono-code uppercase tracking-wider text-zinc-400">
            Linked Backup Accounts ({backupEmails.length})
          </p>

          {backupEmails.length > 0 ? (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800/80 overflow-hidden bg-zinc-50/50 dark:bg-zinc-900/30">
              {backupEmails.map((email) => (
                <div
                  key={email}
                  className="flex items-center justify-between p-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="p-1.5 rounded-lg bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                      <Mail className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-mono-code text-zinc-900 dark:text-zinc-100">
                      {email}
                    </span>
                  </div>

                  {!isBackupUser && (
                    <button
                      type="button"
                      onClick={() => handleRemoveBackupEmail(email)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
                      title="Unlink backup email"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                No backup emails linked yet. Add a secondary email above to establish emergency access.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* 4. SECURE LOCAL EXPORT & IMPORT FILE SYSTEM (STRICT TWO-LAYER LOCK) */}
      <div className="rounded-3xl bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#222222] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white uppercase tracking-wider font-mono-code text-[11px]">
              Secure Local Export & Import
            </h2>
            <span className="text-[10px] font-mono-code font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
              Two-Layer Lock
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
            Strictly local encrypted file exchange with zero cloud sync. Exporting or restoring a backup file mandates a two-step sequence:
            <span className="font-semibold text-zinc-900 dark:text-zinc-200">
              {" "}Master PIN + Native Device Fingerprint Scanner
            </span>
            . No screen-lock PIN fallbacks or third-party 2FA services.
          </p>
        </div>

        {/* Status message */}
        {importStatusMessage && (
          <div
            className={`p-3.5 rounded-2xl text-xs flex items-center gap-2.5 ${
              importStatusMessage.type === "success"
                ? "bg-emerald-500/10 border border-emerald-500/20 text-emerald-500"
                : "bg-rose-500/10 border border-rose-500/20 text-rose-500"
            }`}
          >
            {importStatusMessage.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{importStatusMessage.text}</span>
          </div>
        )}

        {/* Hidden File Input for Import */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".keyora,.json"
          onChange={handleFileSelected}
          className="hidden"
        />

        {/* Action Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {/* Export Button */}
          <button
            type="button"
            onClick={handleInitiateExport}
            className="flex items-center justify-between p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all text-left active:scale-[0.99] group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-zinc-950 text-white dark:bg-white dark:text-black">
                <Download className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-zinc-900 dark:text-white">
                  Export Encrypted Vault
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Save local AES-256 .keyora file
                </p>
              </div>
            </div>
            <Fingerprint className="w-4 h-4 text-amber-500 opacity-60 group-hover:opacity-100 transition-opacity" />
          </button>

          {/* Import Button */}
          <button
            type="button"
            onClick={handleInitiateImportClick}
            className="flex items-center justify-between p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-all text-left active:scale-[0.99] group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-400 text-black">
                <Upload className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold text-zinc-900 dark:text-white">
                  Import Vault Backup
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Restore from local backup file
                </p>
              </div>
            </div>
            <Fingerprint className="w-4 h-4 text-amber-500 opacity-60 group-hover:opacity-100 transition-opacity" />
          </button>
        </div>
      </div>

      {/* 5. Cryptography & Storage Diagnostics */}
      <div className="rounded-3xl bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#222222] p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-sm font-bold text-zinc-900 dark:text-white uppercase tracking-wider font-mono-code text-[11px]">
          Architecture Diagnostics
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800/80 space-y-1">
            <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span>Client Cryptography</span>
            </div>
            <p className="text-zinc-500 dark:text-zinc-400 font-mono-code">
              AES-GCM-256 + PBKDF2 (SHA-256)
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/80 dark:border-zinc-800/80 space-y-1">
            <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 font-semibold">
              <Database className="w-4 h-4 text-cyan-400" />
              <span>Storage Backend</span>
            </div>
            <p className="text-zinc-500 dark:text-zinc-400 font-mono-code">
              {isDemoMode ? "Local Zero-Knowledge Enclave" : "Firebase Cloud Firestore"}
            </p>
          </div>
        </div>
      </div>

      {/* 6. Account Profile & Logout */}
      <div className="rounded-3xl bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#222222] p-5 sm:p-6 shadow-sm space-y-4">
        <h2 className="text-sm font-bold text-zinc-900 dark:text-white uppercase tracking-wider font-mono-code text-[11px]">
          Account
        </h2>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center font-bold text-sm text-zinc-900 dark:text-zinc-100">
              <User className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {user?.displayName || "Keyora Account"}
              </p>
              <p className="text-xs text-zinc-400">{user?.email}</p>
            </div>
          </div>

          <Button variant="danger" size="sm" onClick={logout}>
            <LogOut className="w-3.5 h-3.5 mr-1.5" />
            <span>Sign Out</span>
          </Button>
        </div>
      </div>

      {/* Change PIN Modal */}
      <AnimatePresence>
        {isChangePinOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-sm bg-white dark:bg-[#0e0e0e] border border-zinc-200 dark:border-[#242424] rounded-3xl p-6 shadow-2xl relative"
            >
              <div className="flex items-center justify-between pb-3 mb-2 border-b border-zinc-100 dark:border-[#222222]">
                <h3 className="font-bold text-sm text-zinc-900 dark:text-white">
                  Change Security PIN
                </h3>
                <button
                  type="button"
                  onClick={() => setIsChangePinOpen(false)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {pinSuccess ? (
                <div className="py-8 flex flex-col items-center justify-center text-center space-y-2">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500" />
                  <p className="font-bold text-sm text-zinc-900 dark:text-white">
                    PIN Updated Successfully
                  </p>
                </div>
              ) : pinStep === "old" ? (
                <PinPad
                  title="Current PIN"
                  subtitle="Enter your existing 4-digit PIN."
                  error={pinError}
                  clearError={() => setPinError(null)}
                  onComplete={handleOldPinSubmit}
                />
              ) : pinStep === "new" ? (
                <PinPad
                  title="New PIN"
                  subtitle="Choose a new 4-digit security PIN."
                  error={pinError}
                  clearError={() => setPinError(null)}
                  onComplete={handleNewPinSubmit}
                />
              ) : (
                <PinPad
                  title="Confirm New PIN"
                  subtitle="Re-enter your new PIN to confirm."
                  error={pinError}
                  clearError={() => setPinError(null)}
                  onComplete={handleConfirmPinSubmit}
                />
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Two-Layer Security Authentication Modal */}
      <TwoLayerAuthModal
        isOpen={twoLayerAction !== null}
        onClose={() => setTwoLayerAction(null)}
        title={twoLayerAction === "export" ? "Authorize Vault Export" : "Authorize Vault Import"}
        subtitle={
          twoLayerAction === "export"
            ? "Complete two-layer verification to export your encrypted vault package."
            : "Complete two-layer verification to restore backup records into your vault."
        }
        actionName={twoLayerAction === "export" ? "Vault Export" : "Vault Import"}
        onSuccess={handleTwoLayerVerified}
      />
    </div>
  );
}
