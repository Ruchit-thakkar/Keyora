"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { useAuth } from "./AuthContext";
import { generateSalt, derivePinVerifier, verifyPinVerifier } from "@/lib/crypto";
import {
  isBiometricsAvailable,
  isVaultPasskeyRegistered,
  registerVaultPasskey,
  authenticateVaultPasskey,
  removeVaultPasskey,
  getPlatformDeviceHint,
} from "@/lib/biometrics";
import { db, canUseFirestoreSession } from "@/lib/firebase";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { SecurityProfile } from "@/types";

interface PinContextType {
  hasPin: boolean | null;
  pinConfigured: boolean | null;
  loading: boolean;
  isUnlocked: boolean;
  isBiometricSupported: boolean;
  isDeviceRegistered: boolean;
  deviceUnlockLabel: string;
  setupPin: (pin: string) => Promise<{ success: boolean; error?: string }>;
  verifyAndUnlock: (pin: string) => Promise<boolean>;
  verifyMasterPin: (pin: string) => Promise<boolean>;
  registerDeviceUnlock: () => Promise<{ success: boolean; error?: string }>;
  unregisterDeviceUnlock: () => void;
  unlockWithDevice: () => Promise<{
    success: boolean;
    cancelled?: boolean;
    error?: string;
  }>;
  lockVault: () => void;
  changePin: (oldPin: string, newPin: string) => Promise<{ success: boolean; error?: string }>;
  tempPin: string | null;
  setTempPin: (pin: string | null) => void;
  refreshPinStatus: () => Promise<void>;
}

const PinContext = createContext<PinContextType>({
  hasPin: null,
  pinConfigured: null,
  loading: true,
  isUnlocked: false,
  isBiometricSupported: false,
  isDeviceRegistered: false,
  deviceUnlockLabel: "Fingerprint / Device PIN",
  setupPin: async () => ({ success: false }),
  verifyAndUnlock: async () => false,
  verifyMasterPin: async () => false,
  registerDeviceUnlock: async () => ({ success: false }),
  unregisterDeviceUnlock: () => {},
  unlockWithDevice: async () => ({ success: false }),
  lockVault: () => {},
  changePin: async () => ({ success: false }),
  tempPin: null,
  setTempPin: () => {},
  refreshPinStatus: async () => {},
});

export function PinProvider({ children }: { children: React.ReactNode }) {
  const { user, effectiveUid, isBackupUser, loading: authLoading } = useAuth();
  const [pinConfigured, setPinConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [securityProfile, setSecurityProfile] = useState<SecurityProfile | null>(null);
  const [isBiometricSupported, setIsBiometricSupported] = useState(false);
  const [deviceRegistrationVersion, setDeviceRegistrationVersion] = useState(0);

  // STRICT IN-MEMORY TEMPORARY PIN STATE (Never persisted to storage, URL, or cookies)
  const [tempPin, setTempPin] = useState<string | null>(null);

  const targetUid = effectiveUid || user?.uid;

  useEffect(() => {
    let active = true;
    void (async () => {
      const available = await isBiometricsAvailable();
      if (active) setIsBiometricSupported(available);
    })();
    return () => {
      active = false;
    };
  }, []);

  const isDeviceRegistered = Boolean(
    targetUid &&
      isBiometricSupported &&
      deviceRegistrationVersion >= 0 &&
      isVaultPasskeyRegistered(targetUid)
  );
  const deviceUnlockLabel = getPlatformDeviceHint().label;

  const loadSecuritySettings = useCallback(async () => {
    if (authLoading) return;

    if (!user || !targetUid) {
      setPinConfigured(null);
      setSecurityProfile(null);
      setIsUnlocked(false);
      setLoading(false);
      return;
    }

    setLoading(true);

    if (canUseFirestoreSession(user) && db) {
      try {
        const secRef = doc(db, "users", targetUid, "security", "settings");
        const snap = await getDoc(secRef);

        if (snap.exists()) {
          const data = snap.data();
          if (data && data.pinConfigured === true && data.pinVerifier && data.pinSalt) {
            const profile: SecurityProfile = {
              pinSalt: data.pinSalt,
              pinVerifier: data.pinVerifier,
              pinVersion: data.pinVersion || 1,
              pinConfigured: true,
              vaultSalt: data.vaultSalt,
              createdAt: data.createdAt,
              updatedAt: data.updatedAt,
            };
            setSecurityProfile(profile);
            setPinConfigured(true);
          } else {
            setPinConfigured(false);
            setSecurityProfile(null);
          }
        } else {
          // Check fallback doc if previous version used profile doc
          const fallbackRef = doc(db, "users", targetUid, "security", "profile");
          const fallbackSnap = await getDoc(fallbackRef);
          if (fallbackSnap.exists()) {
            const fbData = fallbackSnap.data();
            const profile: SecurityProfile = {
              pinSalt: fbData.pinSalt,
              pinVerifier: fbData.pinVerifier || fbData.pinHash,
              pinVersion: 1,
              pinConfigured: true,
            };
            setSecurityProfile(profile);
            setPinConfigured(true);
          } else {
            setPinConfigured(false);
            setSecurityProfile(null);
          }
        }
      } catch (err) {
        console.warn(
          "Unable to read Firestore security settings (check that firestore.rules are published to your Firebase project):",
          err
        );
        const local = localStorage.getItem(`keyora_security_${targetUid}`);
        if (local) {
          try {
            const parsed = JSON.parse(local);
            if (parsed.pinConfigured) {
              setSecurityProfile(parsed);
              setPinConfigured(true);
              setLoading(false);
              return;
            }
          } catch {
            // ignore
          }
        }
        setPinConfigured(false);
      }
    } else {
      // Local development without Firebase configured
      const local = localStorage.getItem(`keyora_security_${targetUid}`);
      if (local) {
        try {
          const parsed = JSON.parse(local);
          if (parsed.pinConfigured) {
            setSecurityProfile(parsed);
            setPinConfigured(true);
          } else {
            setPinConfigured(false);
          }
        } catch {
          setPinConfigured(false);
        }
      } else {
        setPinConfigured(false);
      }
    }

    setLoading(false);
  }, [user, targetUid, authLoading]);

  useEffect(() => {
    loadSecuritySettings();
  }, [loadSecuritySettings]);

  const setupPin = async (
    pin: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user || !targetUid) {
      return {
        success: false,
        error: "You must be signed in to configure a PIN.",
      };
    }

    if (isBackupUser) {
      return {
        success: false,
        error: "Linked backup accounts cannot create or overwrite the Master PIN.",
      };
    }

    if (!pin || pin.length !== 4 || !/^\d{4}$/.test(pin)) {
      return {
        success: false,
        error: "PIN must contain exactly 4 digits.",
      };
    }

    try {
      // Cryptographically derive salt and verifier using Web Crypto API
      const pinSalt = generateSalt(16);
      const vaultSalt = generateSalt(16);
      const pinVerifier = await derivePinVerifier(pin, pinSalt);

      const profilePayload: SecurityProfile = {
        pinSalt,
        pinVerifier,
        pinVersion: 1,
        pinConfigured: true,
        vaultSalt,
      };

      if (canUseFirestoreSession(user) && db) {
        const secRef = doc(db, "users", targetUid, "security", "settings");
        await setDoc(secRef, {
          pinSalt,
          pinVerifier,
          pinVersion: 1,
          pinConfigured: true,
          vaultSalt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        localStorage.setItem(
          `keyora_security_${targetUid}`,
          JSON.stringify(profilePayload)
        );
      }

      setSecurityProfile(profilePayload);
      setPinConfigured(true);
      setIsUnlocked(true);
      setTempPin(null); // Clear in-memory PIN immediately after derivation

      return { success: true };
    } catch (err: unknown) {
      console.error("Firestore PIN save error:", err);
      const msg =
        err instanceof Error && err.message.includes("offline")
          ? "Unable to save your security settings. Check your internet connection and try again."
          : "Unable to save your security settings. Please try again.";
      return { success: false, error: msg };
    }
  };

  const verifyMasterPin = async (pin: string): Promise<boolean> => {
    if (!securityProfile) return false;

    try {
      return await verifyPinVerifier(
        pin,
        securityProfile.pinVerifier,
        securityProfile.pinSalt
      );
    } catch {
      return false;
    }
  };

  const verifyAndUnlock = async (pin: string): Promise<boolean> => {
    if (!user || !securityProfile) return false;

    const isValid = await verifyMasterPin(pin);
    if (isValid) {
      setIsUnlocked(true);
      return true;
    }
    return false;
  };

  const registerDeviceUnlock = useCallback(async (): Promise<{
    success: boolean;
    error?: string;
  }> => {
    if (!user || !targetUid) {
      return {
        success: false,
        error: "You must be signed in to register this device.",
      };
    }

    const res = await registerVaultPasskey(
      targetUid,
      user.email || "user@keyora.vault"
    );
    if (res.success) {
      setDeviceRegistrationVersion((v) => v + 1);
    }
    return res;
  }, [user, targetUid]);

  const unregisterDeviceUnlock = useCallback(() => {
    if (!targetUid) return;
    removeVaultPasskey(targetUid);
    setDeviceRegistrationVersion((v) => v + 1);
  }, [targetUid]);

  const unlockWithDevice = useCallback(async (): Promise<{
    success: boolean;
    cancelled?: boolean;
    error?: string;
  }> => {
    if (!user || !targetUid || !securityProfile) {
      return {
        success: false,
        error: "Vault security profile is not ready yet.",
      };
    }

    const res = await authenticateVaultPasskey(targetUid);
    if (res.success) {
      setIsUnlocked(true);
    }
    return res;
  }, [user, targetUid, securityProfile]);

  const lockVault = () => {
    setIsUnlocked(false);
  };

  const changePin = async (
    oldPin: string,
    newPin: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user || !targetUid || !securityProfile) {
      return { success: false, error: "Security settings not found." };
    }

    if (isBackupUser) {
      return {
        success: false,
        error: "Linked backup accounts cannot change the primary account Master PIN.",
      };
    }

    const isOldValid = await verifyPinVerifier(
      oldPin,
      securityProfile.pinVerifier,
      securityProfile.pinSalt
    );
    if (!isOldValid) {
      return { success: false, error: "Incorrect current PIN." };
    }

    if (!newPin || newPin.length !== 4 || !/^\d{4}$/.test(newPin)) {
      return { success: false, error: "New PIN must contain exactly 4 digits." };
    }

    try {
      const newSalt = generateSalt(16);
      const newVerifier = await derivePinVerifier(newPin, newSalt);

      const updatedPayload = {
        pinSalt: newSalt,
        pinVerifier: newVerifier,
        pinVersion: (securityProfile.pinVersion || 1) + 1,
        pinConfigured: true,
        updatedAt: serverTimestamp(),
      };

      if (canUseFirestoreSession(user) && db) {
        const secRef = doc(db, "users", targetUid, "security", "settings");
        await setDoc(secRef, updatedPayload, { merge: true });
      } else {
        localStorage.setItem(
          `keyora_security_${targetUid}`,
          JSON.stringify({
            ...securityProfile,
            pinSalt: newSalt,
            pinVerifier: newVerifier,
            pinVersion: (securityProfile.pinVersion || 1) + 1,
          })
        );
      }

      setSecurityProfile((prev) =>
        prev
          ? {
              ...prev,
              pinSalt: newSalt,
              pinVerifier: newVerifier,
              pinVersion: (prev.pinVersion || 1) + 1,
            }
          : null
      );

      return { success: true };
    } catch {
      return {
        success: false,
        error: "Unable to update your security settings. Please try again.",
      };
    }
  };

  return (
    <PinContext.Provider
      value={{
        hasPin: pinConfigured,
        pinConfigured,
        loading: loading || authLoading,
        isUnlocked,
        isBiometricSupported,
        isDeviceRegistered,
        deviceUnlockLabel,
        setupPin,
        verifyAndUnlock,
        verifyMasterPin,
        registerDeviceUnlock,
        unregisterDeviceUnlock,
        unlockWithDevice,
        lockVault,
        changePin,
        tempPin,
        setTempPin,
        refreshPinStatus: loadSecuritySettings,
      }}
    >
      {children}
    </PinContext.Provider>
  );
}

export const usePin = () => useContext(PinContext);
