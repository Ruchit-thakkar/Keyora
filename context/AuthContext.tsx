"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { UserProfile, BackupEmailMapping } from "@/types";
import {
  auth,
  googleProvider,
  isFirebaseConfigured,
  db,
} from "@/lib/firebase";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  updateProfile,
} from "firebase/auth";
import {
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  serverTimestamp,
} from "firebase/firestore";

interface AuthContextType {
  user: UserProfile | null;
  effectiveUid: string | null;
  loading: boolean;
  isDemoMode: boolean;
  isBackupUser: boolean;
  primaryEmail: string | null;
  backupEmails: string[];
  registerWithEmail: (name: string, email: string, pass: string) => Promise<void>;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  loginWithGoogle: () => Promise<{ isBackupUser?: boolean; primaryEmail?: string }>;
  addBackupEmail: (email: string) => Promise<{ success: boolean; error?: string }>;
  removeBackupEmail: (email: string) => Promise<{ success: boolean; error?: string }>;
  refreshBackupEmails: () => Promise<void>;
  continueAsGuest: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  effectiveUid: null,
  loading: true,
  isDemoMode: false,
  isBackupUser: false,
  primaryEmail: null,
  backupEmails: [],
  registerWithEmail: async () => {},
  loginWithEmail: async () => {},
  loginWithGoogle: async () => ({}),
  addBackupEmail: async () => ({ success: false }),
  removeBackupEmail: async () => ({ success: false }),
  refreshBackupEmails: async () => {},
  continueAsGuest: () => {},
  logout: async () => {},
});

const DEMO_USER_KEY = "keyora_demo_user";
const BACKUP_MAPPINGS_STORAGE_KEY = "keyora_backup_mappings";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [backupEmails, setBackupEmails] = useState<string[]>([]);
  const isDemoMode = !isFirebaseConfigured;

  // Helper to check backup mapping from Firestore or local storage
  const lookupBackupMapping = async (email: string): Promise<BackupEmailMapping | null> => {
    const normalized = email.toLowerCase().trim();

    // 1. Check local storage mirror
    try {
      const stored = localStorage.getItem(BACKUP_MAPPINGS_STORAGE_KEY);
      if (stored) {
        const mappings = JSON.parse(stored) as Record<string, BackupEmailMapping>;
        if (mappings[normalized]) {
          return mappings[normalized];
        }
      }
    } catch {
      // ignore parse error
    }

    // 2. Check Firestore (only when Firebase Auth session is active)
    if (isFirebaseConfigured && db && auth?.currentUser) {
      try {
        const mapRef = doc(db, "backup_mappings", normalized);
        const snap = await getDoc(mapRef);
        if (snap.exists()) {
          return snap.data() as BackupEmailMapping;
        }
      } catch (err) {
        console.warn("Firestore backup mapping lookup notice:", err);
      }
    }

    return null;
  };

  const loadBackupEmailsForUser = useCallback(async (uid: string) => {
    // Check local storage
    const local = localStorage.getItem(`keyora_backup_emails_${uid}`);
    if (local) {
      try {
        setBackupEmails(JSON.parse(local));
      } catch {
        // ignore
      }
    }

    // Check Firestore only if Firebase Auth is actively signed in (avoids permission errors for guest/unauthenticated sessions)
    if (
      isFirebaseConfigured &&
      db &&
      auth?.currentUser &&
      !uid.startsWith("demo_") &&
      !uid.startsWith("guest_")
    ) {
      try {
        const userRef = doc(db, "users", uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const data = snap.data();
          if (Array.isArray(data.backupEmails)) {
            setBackupEmails(data.backupEmails);
            localStorage.setItem(
              `keyora_backup_emails_${uid}`,
              JSON.stringify(data.backupEmails)
            );
          }
        }
      } catch (err) {
        console.warn(
          "Firestore loadBackupEmails notice (ensure firestore.rules are deployed to your Firebase project):",
          err
        );
      }
    }
  }, []);

  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        if (firebaseUser) {
          const email = firebaseUser.email?.toLowerCase().trim() || "";
          // Check if this signed-in user is a registered backup email for a primary account
          const mapping = await lookupBackupMapping(email);

          let profile: UserProfile;
          if (mapping && mapping.primaryUid !== firebaseUser.uid) {
            // Logged in via backup email: map directly to primary account!
            profile = {
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              displayName: firebaseUser.displayName,
              effectiveUid: mapping.primaryUid,
              isBackupUser: true,
              primaryEmail: mapping.primaryEmail,
            };
            loadBackupEmailsForUser(mapping.primaryUid);
          } else {
            profile = {
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              displayName: firebaseUser.displayName,
              effectiveUid: firebaseUser.uid,
              isBackupUser: false,
              primaryEmail: null,
            };
            loadBackupEmailsForUser(firebaseUser.uid);
          }

          setUser(profile);
          localStorage.setItem(DEMO_USER_KEY, JSON.stringify(profile));
        } else {
          // Only restore an explicit local Guest session when Firebase Auth has no signed-in user;
          // discard stale cached non-guest users so we never query Firestore unauthenticated.
          const stored = localStorage.getItem(DEMO_USER_KEY);
          if (stored) {
            try {
              const parsed = JSON.parse(stored) as UserProfile;
              if (parsed.isAnonymous) {
                setUser(parsed);
              } else {
                localStorage.removeItem(DEMO_USER_KEY);
                setUser(null);
              }
            } catch {
              localStorage.removeItem(DEMO_USER_KEY);
              setUser(null);
            }
          } else {
            setUser(null);
          }
        }
        setLoading(false);
      });
      return () => unsubscribe();
    } else {
      // Local Enclave Mode
      const stored = localStorage.getItem(DEMO_USER_KEY);
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          setUser(parsed);
          if (parsed.effectiveUid || parsed.uid) {
            loadBackupEmailsForUser(parsed.effectiveUid || parsed.uid);
          }
        } catch {
          setUser(null);
        }
      }
      setLoading(false);
    }
  }, [isDemoMode, loadBackupEmailsForUser]);

  const registerWithEmail = async (name: string, email: string, pass: string) => {
    if (isFirebaseConfigured && auth) {
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
        try {
          await updateProfile(userCredential.user, { displayName: name });
        } catch {
          // ignore
        }

        if (db) {
          try {
            await setDoc(doc(db, "users", userCredential.user.uid), {
              email,
              displayName: name,
              createdAt: serverTimestamp(),
              backupEmails: [],
            });
          } catch (dbErr) {
            console.warn("Firestore profile creation notice:", dbErr);
          }
        }

        const newUser: UserProfile = {
          uid: userCredential.user.uid,
          email: userCredential.user.email,
          displayName: name,
          effectiveUid: userCredential.user.uid,
          isBackupUser: false,
        };
        setUser(newUser);
        localStorage.setItem(DEMO_USER_KEY, JSON.stringify(newUser));
      } catch (err: unknown) {
        const fbErr = err as { code?: string; message?: string };
        if (fbErr?.code === "auth/operation-not-allowed") {
          throw new Error(
            "Email/Password sign-in is not yet enabled in Firebase Console. Enable it in Authentication settings."
          );
        } else if (fbErr?.code === "auth/email-already-in-use") {
          throw new Error("An account already exists with this email. Please log in.");
        } else if (fbErr?.code === "auth/weak-password") {
          throw new Error("Password is too weak. Please use at least 8 characters.");
        } else {
          throw new Error(fbErr?.message || "Failed to create account.");
        }
      }
    } else {
      const demoUser: UserProfile = {
        uid: "demo_usr_" + Math.random().toString(36).substring(2, 9),
        email,
        displayName: name,
        effectiveUid: "demo_usr_" + Math.random().toString(36).substring(2, 9),
        isBackupUser: false,
      };
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
      setUser(demoUser);
    }
  };

  const loginWithEmail = async (email: string, pass: string) => {
    if (isFirebaseConfigured && auth) {
      try {
        const userCredential = await signInWithEmailAndPassword(auth, email, pass);
        const normalized = email.toLowerCase().trim();
        const mapping = await lookupBackupMapping(normalized);

        let loggedUser: UserProfile;
        if (mapping && mapping.primaryUid !== userCredential.user.uid) {
          loggedUser = {
            uid: userCredential.user.uid,
            email: userCredential.user.email,
            displayName: userCredential.user.displayName,
            effectiveUid: mapping.primaryUid,
            isBackupUser: true,
            primaryEmail: mapping.primaryEmail,
          };
          loadBackupEmailsForUser(mapping.primaryUid);
        } else {
          loggedUser = {
            uid: userCredential.user.uid,
            email: userCredential.user.email,
            displayName: userCredential.user.displayName,
            effectiveUid: userCredential.user.uid,
            isBackupUser: false,
            primaryEmail: null,
          };
          loadBackupEmailsForUser(userCredential.user.uid);
        }

        setUser(loggedUser);
        localStorage.setItem(DEMO_USER_KEY, JSON.stringify(loggedUser));
      } catch (err: unknown) {
        const fbErr = err as { code?: string; message?: string };
        if (
          fbErr?.code === "auth/invalid-credential" ||
          fbErr?.code === "auth/user-not-found" ||
          fbErr?.code === "auth/wrong-password"
        ) {
          throw new Error("Incorrect email or password. Please try again.");
        } else {
          throw new Error(fbErr?.message || "Failed to sign in.");
        }
      }
    } else {
      let demoUser: UserProfile;
      const stored = localStorage.getItem(DEMO_USER_KEY);
      if (stored) {
        demoUser = JSON.parse(stored);
        demoUser.email = email;
      } else {
        demoUser = {
          uid: "demo_usr_" + Math.random().toString(36).substring(2, 9),
          email,
          displayName: email.split("@")[0],
          effectiveUid: "demo_usr_" + Math.random().toString(36).substring(2, 9),
        };
      }
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
      setUser(demoUser);
    }
  };

  const loginWithGoogle = async (): Promise<{
    isBackupUser?: boolean;
    primaryEmail?: string;
  }> => {
    if (isFirebaseConfigured && auth && googleProvider) {
      try {
        const result = await signInWithPopup(auth, googleProvider);
        const googleEmail = (result.user.email || "").toLowerCase().trim();

        // 1. Immediately check database to see if email is registered as a backup email
        const mapping = await lookupBackupMapping(googleEmail);

        if (mapping && mapping.primaryUid !== result.user.uid) {
          // IT IS A LINKED BACKUP EMAIL:
          // Directly map to primary user's existing data record!
          // Do NOT create a separate/blank account for it.
          const backupProfile: UserProfile = {
            uid: result.user.uid,
            email: result.user.email,
            displayName: result.user.displayName,
            effectiveUid: mapping.primaryUid,
            isBackupUser: true,
            primaryEmail: mapping.primaryEmail,
          };

          setUser(backupProfile);
          localStorage.setItem(DEMO_USER_KEY, JSON.stringify(backupProfile));
          await loadBackupEmailsForUser(mapping.primaryUid);

          return { isBackupUser: true, primaryEmail: mapping.primaryEmail };
        }

        // Standard Primary User Google Login
        if (db) {
          try {
            const userRef = doc(db, "users", result.user.uid);
            const snap = await getDoc(userRef);
            if (!snap.exists()) {
              await setDoc(userRef, {
                email: result.user.email,
                displayName: result.user.displayName,
                createdAt: serverTimestamp(),
                backupEmails: [],
              });
            }
          } catch (dbErr) {
            console.warn("Firestore profile sync notice:", dbErr);
          }
        }

        const profile: UserProfile = {
          uid: result.user.uid,
          email: result.user.email,
          displayName: result.user.displayName,
          effectiveUid: result.user.uid,
          isBackupUser: false,
          primaryEmail: null,
        };

        setUser(profile);
        localStorage.setItem(DEMO_USER_KEY, JSON.stringify(profile));
        await loadBackupEmailsForUser(result.user.uid);

        return { isBackupUser: false };
      } catch (err: unknown) {
        const fbErr = err as { code?: string; message?: string };
        if (fbErr?.code === "auth/popup-closed-by-user") {
          return {};
        }
        throw new Error(fbErr?.message || "Google sign-in failed.");
      }
    } else {
      // Local Demo Mode
      const demoEmail = "alex.backup@gmail.com";
      const mapping = await lookupBackupMapping(demoEmail);

      const demoUser: UserProfile = {
        uid: "demo_google_usr",
        email: demoEmail,
        displayName: "Alex Backup",
        effectiveUid: mapping ? mapping.primaryUid : "demo_google_usr",
        isBackupUser: Boolean(mapping),
        primaryEmail: mapping ? mapping.primaryEmail : null,
      };
      localStorage.setItem(DEMO_USER_KEY, JSON.stringify(demoUser));
      setUser(demoUser);
      return { isBackupUser: Boolean(mapping), primaryEmail: mapping?.primaryEmail };
    }
  };

  const addBackupEmail = async (
    newEmail: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user) return { success: false, error: "Must be signed in." };

    const primaryUid = user.effectiveUid || user.uid;
    const primaryEmail = user.primaryEmail || user.email || "";
    const normalized = newEmail.toLowerCase().trim();

    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return { success: false, error: "Please enter a valid email address." };
    }

    if (normalized === primaryEmail.toLowerCase().trim()) {
      return { success: false, error: "Cannot add your primary email as a backup." };
    }

    if (backupEmails.includes(normalized)) {
      return { success: false, error: "This email is already added as a backup." };
    }

    try {
      const updatedList = [...backupEmails, normalized];

      // 1. Update in Firestore
      if (isFirebaseConfigured && db) {
        // Create mapping in backup_mappings/{email}
        const mappingRef = doc(db, "backup_mappings", normalized);
        await setDoc(mappingRef, {
          primaryUid,
          primaryEmail,
          backupEmail: normalized,
          createdAt: serverTimestamp(),
        });

        // Add to primary user's document
        const userRef = doc(db, "users", primaryUid);
        await setDoc(userRef, { backupEmails: updatedList }, { merge: true });
      }

      // 2. Local mirror update
      const storedMappings = localStorage.getItem(BACKUP_MAPPINGS_STORAGE_KEY);
      const mappingsMap = storedMappings ? JSON.parse(storedMappings) : {};
      mappingsMap[normalized] = {
        primaryUid,
        primaryEmail,
        backupEmail: normalized,
        createdAt: Date.now(),
      };
      localStorage.setItem(BACKUP_MAPPINGS_STORAGE_KEY, JSON.stringify(mappingsMap));
      localStorage.setItem(
        `keyora_backup_emails_${primaryUid}`,
        JSON.stringify(updatedList)
      );

      setBackupEmails(updatedList);
      return { success: true };
    } catch (err: unknown) {
      console.error("Add backup email error:", err);
      const msg = err instanceof Error ? err.message : "Failed to link backup email.";
      return { success: false, error: msg };
    }
  };

  const removeBackupEmail = async (
    targetEmail: string
  ): Promise<{ success: boolean; error?: string }> => {
    if (!user) return { success: false, error: "Must be signed in." };

    const primaryUid = user.effectiveUid || user.uid;
    const normalized = targetEmail.toLowerCase().trim();

    try {
      const updatedList = backupEmails.filter((e) => e.toLowerCase() !== normalized);

      // 1. Delete from Firestore
      if (isFirebaseConfigured && db) {
        const mappingRef = doc(db, "backup_mappings", normalized);
        await deleteDoc(mappingRef);

        const userRef = doc(db, "users", primaryUid);
        await setDoc(userRef, { backupEmails: updatedList }, { merge: true });
      }

      // 2. Local mirror update
      const storedMappings = localStorage.getItem(BACKUP_MAPPINGS_STORAGE_KEY);
      if (storedMappings) {
        const mappingsMap = JSON.parse(storedMappings);
        delete mappingsMap[normalized];
        localStorage.setItem(BACKUP_MAPPINGS_STORAGE_KEY, JSON.stringify(mappingsMap));
      }
      localStorage.setItem(
        `keyora_backup_emails_${primaryUid}`,
        JSON.stringify(updatedList)
      );

      setBackupEmails(updatedList);
      return { success: true };
    } catch (err: unknown) {
      console.error("Remove backup email error:", err);
      const msg = err instanceof Error ? err.message : "Failed to remove backup email.";
      return { success: false, error: msg };
    }
  };

  const continueAsGuest = () => {
    const guestUser: UserProfile = {
      uid: "guest_" + Math.random().toString(36).substring(2, 9),
      email: "guest@keyora.vault",
      displayName: "Guest User",
      isAnonymous: true,
      effectiveUid: "guest_" + Math.random().toString(36).substring(2, 9),
      isBackupUser: false,
    };
    localStorage.setItem(DEMO_USER_KEY, JSON.stringify(guestUser));
    setUser(guestUser);
  };

  const logout = async () => {
    if (isFirebaseConfigured && auth) {
      try {
        await firebaseSignOut(auth);
      } catch (err) {
        console.warn("Sign out notice:", err);
      }
    }
    localStorage.removeItem(DEMO_USER_KEY);
    sessionStorage.clear();
    setUser(null);
    setBackupEmails([]);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        effectiveUid: user?.effectiveUid || user?.uid || null,
        loading,
        isDemoMode,
        isBackupUser: Boolean(user?.isBackupUser),
        primaryEmail: user?.primaryEmail || null,
        backupEmails,
        registerWithEmail,
        loginWithEmail,
        loginWithGoogle,
        addBackupEmail,
        removeBackupEmail,
        refreshBackupEmails: async () => {
          const uid = user?.effectiveUid || user?.uid;
          if (uid) await loadBackupEmailsForUser(uid);
        },
        continueAsGuest,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
