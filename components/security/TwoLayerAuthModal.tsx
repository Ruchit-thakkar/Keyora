"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { usePin } from "@/context/PinContext";
import { verifyDeviceFingerprint, isBiometricsAvailable } from "@/lib/biometrics";
import { PinPad } from "@/components/security/PinPad";
import { Button } from "@/components/ui/Button";
import {
  Fingerprint,
  ShieldAlert,
  CheckCircle2,
  X,
  Lock,
  ArrowRight,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface TwoLayerAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  actionName: string;
  onSuccess: (masterPin: string) => Promise<void>;
}

export function TwoLayerAuthModal({
  isOpen,
  onClose,
  title,
  subtitle,
  actionName,
  onSuccess,
}: TwoLayerAuthModalProps) {
  const { user, effectiveUid } = useAuth();
  const { verifyMasterPin } = usePin();

  const [step, setStep] = useState<1 | 2>(1);
  const [pin, setPin] = useState<string>("");
  const [pinError, setPinError] = useState<string | null>(null);

  // Biometric state
  const [isBioScanning, setIsBioScanning] = useState(false);
  const [bioError, setBioError] = useState<string | null>(null);
  const [bioSuccess, setBioSuccess] = useState(false);
  const [isProcessingFinal, setIsProcessingFinal] = useState(false);

  const isTriggeredRef = useRef(false);

  // Reset modal state when opened
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setPin("");
      setPinError(null);
      setBioError(null);
      setBioSuccess(false);
      setIsBioScanning(false);
      setIsProcessingFinal(false);
      isTriggeredRef.current = false;
    }
  }, [isOpen]);

  // Handle Step 1 Master PIN submission
  const handlePinComplete = async (enteredPin: string) => {
    setPinError(null);
    const isValid = await verifyMasterPin(enteredPin);
    if (!isValid) {
      setPinError("Incorrect Master PIN. Please check and re-enter.");
      return;
    }

    setPin(enteredPin);
    setStep(2);
  };

  // Trigger Device Native Fingerprint Scanner (WebAuthn Platform Authenticator)
  const triggerFingerprintScan = useCallback(async () => {
    if (!user || isBioScanning) return;
    setIsBioScanning(true);
    setBioError(null);

    const uid = effectiveUid || user.uid;
    const email = user.email || "user@keyora.vault";

    const result = await verifyDeviceFingerprint(uid, email);
    setIsBioScanning(false);

    if (result.success) {
      setBioSuccess(true);
      setIsProcessingFinal(true);
      try {
        await onSuccess(pin);
        setTimeout(() => {
          onClose();
        }, 1200);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Action failed after verification.";
        setBioError(msg);
        setBioSuccess(false);
        setIsProcessingFinal(false);
      }
    } else {
      setBioError(
        result.error ||
          "Device fingerprint verification failed or cancelled. Device biometric required."
      );
    }
  }, [user, effectiveUid, isBioScanning, pin, onSuccess, onClose]);

  // Automatically prompt native fingerprint when Step 2 activates
  useEffect(() => {
    if (step === 2 && !isTriggeredRef.current && !bioSuccess) {
      isTriggeredRef.current = true;
      const timer = setTimeout(() => {
        triggerFingerprintScan();
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [step, triggerFingerprintScan, bioSuccess]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 select-none">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-sm bg-white dark:bg-[#0c0c0c] border border-zinc-200 dark:border-[#222222] rounded-3xl p-6 shadow-2xl relative overflow-hidden"
      >
        {/* Chromatic Top Accent Line */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#ff0055] via-[#00e5ff] to-[#ffe600]" />

        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-zinc-100 dark:border-[#1c1c1c]">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse" />
            <span className="text-[11px] font-mono-code font-bold uppercase tracking-wider text-amber-500">
              Two-Layer Security Lock
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessingFinal}
            className="p-1 rounded-lg text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors disabled:opacity-30"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step Progression Indicators */}
        <div className="flex items-center justify-center gap-2 mb-5">
          <div
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono-code font-semibold transition-all ${
              step === 1
                ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                : "bg-emerald-500/15 text-emerald-500 border border-emerald-500/30"
            }`}
          >
            {step === 2 ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <span>1</span>
            )}
            <span>Master PIN</span>
          </div>

          <ArrowRight className="w-3.5 h-3.5 text-zinc-400" />

          <div
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono-code font-semibold transition-all ${
              step === 2
                ? "bg-amber-400 text-black shadow-sm ring-2 ring-amber-400/30"
                : "bg-zinc-100 dark:bg-zinc-900 text-zinc-400 border border-zinc-200 dark:border-zinc-800"
            }`}
          >
            <span>2</span>
            <span>Fingerprint</span>
          </div>
        </div>

        {/* STEP 1: Primary Account Master PIN */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
                {title}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Step 1: Enter your 4-digit Master PIN to unlock the security layer.
              </p>
            </div>

            <PinPad
              error={pinError}
              clearError={() => setPinError(null)}
              onComplete={handlePinComplete}
            />
          </div>
        )}

        {/* STEP 2: Device Native Fingerprint (WebAuthn Platform Authenticator) */}
        {step === 2 && (
          <div className="py-2 text-center space-y-5">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
                Device Native Fingerprint
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-[280px] mx-auto leading-relaxed">
                Step 2: Touch your device&apos;s physical fingerprint sensor to authorize {actionName}.
              </p>
            </div>

            {/* Tactile Fingerprint Icon Container */}
            <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
              {/* Outer pulsing ring in Keyora mustard */}
              <div
                className={`absolute inset-0 rounded-full transition-all duration-700 ${
                  bioSuccess
                    ? "bg-emerald-500/20 ring-4 ring-emerald-500/30"
                    : isBioScanning
                    ? "bg-amber-400/20 ring-4 ring-amber-400/40 animate-ping"
                    : "bg-zinc-100 dark:bg-zinc-900/80 ring-1 ring-zinc-300 dark:ring-zinc-800"
                }`}
              />

              <div
                className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all ${
                  bioSuccess
                    ? "bg-emerald-500 text-white shadow-lg shadow-emerald-500/30"
                    : isBioScanning
                    ? "bg-amber-400 text-black shadow-lg shadow-amber-400/30"
                    : "bg-white dark:bg-[#141414] border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200"
                }`}
              >
                {bioSuccess ? (
                  <CheckCircle2 className="w-10 h-10 animate-bounce" />
                ) : (
                  <Fingerprint className="w-10 h-10" />
                )}
              </div>
            </div>

            {/* Status messaging */}
            <div className="min-h-12 flex flex-col items-center justify-center px-2">
              {bioSuccess ? (
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-emerald-500 flex items-center gap-1 justify-center">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Fingerprint Verified Successfully</span>
                  </p>
                  <p className="text-[11px] text-zinc-400 font-mono-code">
                    Executing {actionName}...
                  </p>
                </div>
              ) : bioError ? (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 max-w-xs text-center space-y-0.5">
                  <div className="font-semibold flex items-center justify-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>Fingerprint Authorization Failed</span>
                  </div>
                  <p className="text-[11px] opacity-90">{bioError}</p>
                </div>
              ) : isBioScanning ? (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-amber-500 dark:text-amber-400 animate-pulse">
                    Sensor Active — Scan Fingerprint Now
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Awaiting hardware biometric sensor input...
                  </p>
                </div>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Strict hardware fingerprint required. No screen-lock PIN fallback.
                </p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              {!bioSuccess && (
                <button
                  type="button"
                  onClick={triggerFingerprintScan}
                  disabled={isBioScanning}
                  className="w-full py-3 px-4 rounded-xl bg-amber-400 hover:bg-amber-500 active:scale-[0.99] text-black text-xs font-bold transition-all shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Fingerprint className="w-4 h-4" />
                  <span>{isBioScanning ? "Scanning Sensor..." : "Scan Fingerprint"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setBioError(null);
                }}
                disabled={isProcessingFinal}
                className="w-full py-2 px-3 text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white transition-colors"
              >
                Back to Master PIN
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
