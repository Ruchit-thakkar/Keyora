"use client";

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";
import {
  DocumentCategory,
  DocumentEntryDraft,
  EncryptedDocumentEntry,
  PersonDocumentProfile,
} from "@/types";
import { useAuth } from "./AuthContext";
import { usePin } from "./PinContext";
import { db, canUseFirestoreSession } from "@/lib/firebase";
import { deriveKey, encryptText, decryptText } from "@/lib/crypto";
import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
} from "firebase/firestore";

const DEFAULT_DOCUMENT_CATEGORIES: Array<{ id: string; name: string }> = [
  { id: "cat_aadhaar_card", name: "Aadhaar Card" },
  { id: "cat_pan_card", name: "PAN Card" },
  { id: "cat_voter_id", name: "Voter ID" },
];

interface DocumentContextType {
  categories: DocumentCategory[];
  profiles: PersonDocumentProfile[];
  filteredProfiles: PersonDocumentProfile[];
  loading: boolean;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  addCategory: (
    name: string
  ) => Promise<{ success: boolean; category?: DocumentCategory; error?: string }>;
  deleteCategory: (id: string) => Promise<boolean>;
  createPersonProfile: (
    personName: string,
    drafts: DocumentEntryDraft[]
  ) => Promise<PersonDocumentProfile | null>;
  updatePersonProfile: (
    profileId: string,
    personName: string,
    drafts: DocumentEntryDraft[]
  ) => Promise<boolean>;
  deletePersonProfile: (profileId: string) => Promise<boolean>;
  decryptValue: (ciphertext: string, iv: string) => Promise<string | null>;
  decryptProfileForEdit: (
    profile: PersonDocumentProfile
  ) => Promise<DocumentEntryDraft[]>;
  refreshDocuments: () => Promise<void>;
}

const DocumentContext = createContext<DocumentContextType>({
  categories: [],
  profiles: [],
  filteredProfiles: [],
  loading: false,
  searchQuery: "",
  setSearchQuery: () => {},
  addCategory: async () => ({ success: false }),
  deleteCategory: async () => false,
  createPersonProfile: async () => null,
  updatePersonProfile: async () => false,
  deletePersonProfile: async () => false,
  decryptValue: async () => null,
  decryptProfileForEdit: async () => [],
  refreshDocuments: async () => {},
});

export function DocumentProvider({ children }: { children: React.ReactNode }) {
  const { user, effectiveUid } = useAuth();
  const { isUnlocked } = usePin();

  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [profiles, setProfiles] = useState<PersonDocumentProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [masterKey, setMasterKey] = useState<CryptoKey | null>(null);

  const targetUid = effectiveUid || user?.uid;

  useEffect(() => {
    let active = true;
    async function initKey() {
      if (!targetUid) {
        setMasterKey(null);
        return;
      }
      try {
        const key = await deriveKey(targetUid, `salt_vault_${targetUid}`);
        if (active) setMasterKey(key);
      } catch (err) {
        console.error("Document master key derivation failed:", err);
      }
    }
    initKey();
    return () => {
      active = false;
    };
  }, [targetUid]);

  const loadDocumentsData = useCallback(async () => {
    if (!targetUid || !masterKey || !isUnlocked) {
      return;
    }

    setLoading(true);
    const now = Date.now();

    try {
      if (canUseFirestoreSession(user) && db) {
        // 1. Load or seed document_categories collection
        const catCol = collection(db, "users", targetUid, "document_categories");
        const catSnap = await getDocs(catCol);
        let loadedCategories: DocumentCategory[] = [];

        if (catSnap.empty) {
          const seededFlag = localStorage.getItem(`keyora_doc_cats_seeded_${targetUid}`);
          if (!seededFlag) {
            for (let i = 0; i < DEFAULT_DOCUMENT_CATEGORIES.length; i++) {
              const def = DEFAULT_DOCUMENT_CATEGORIES[i];
              const catPayload: DocumentCategory = {
                id: def.id,
                name: def.name,
                isDefault: true,
                createdAt: now + i,
              };
              await setDoc(
                doc(db, "users", targetUid, "document_categories", def.id),
                catPayload
              );
              loadedCategories.push(catPayload);
            }
            localStorage.setItem(`keyora_doc_cats_seeded_${targetUid}`, "true");
          }
        } else {
          loadedCategories = catSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name || ""),
              isDefault: Boolean(data.isDefault),
              createdAt: data.createdAt?.toMillis?.() || data.createdAt || now,
            };
          });
          localStorage.setItem(`keyora_doc_cats_seeded_${targetUid}`, "true");
        }

        loadedCategories.sort((a, b) => a.createdAt - b.createdAt);
        setCategories(loadedCategories);

        // 2. Load encrypted person document profiles
        const docsCol = collection(db, "users", targetUid, "documents");
        const docsSnap = await getDocs(docsCol);
        const loadedProfiles: PersonDocumentProfile[] = docsSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            personName: String(data.personName || ""),
            documents: Array.isArray(data.documents) ? data.documents : [],
            createdAt: data.createdAt?.toMillis?.() || data.createdAt || now,
            updatedAt: data.updatedAt?.toMillis?.() || data.updatedAt || now,
          };
        });

        loadedProfiles.sort((a, b) => b.updatedAt - a.updatedAt);
        setProfiles(loadedProfiles);
      } else {
        // Local Enclave Mode
        const rawCats = localStorage.getItem(`keyora_document_categories_${targetUid}`);
        if (rawCats) {
          try {
            const parsed = JSON.parse(rawCats) as DocumentCategory[];
            parsed.sort((a, b) => a.createdAt - b.createdAt);
            setCategories(parsed);
          } catch {
            setCategories([]);
          }
        } else {
          const seeded: DocumentCategory[] = DEFAULT_DOCUMENT_CATEGORIES.map((def, i) => ({
            id: def.id,
            name: def.name,
            isDefault: true,
            createdAt: now + i,
          }));
          localStorage.setItem(
            `keyora_document_categories_${targetUid}`,
            JSON.stringify(seeded)
          );
          setCategories(seeded);
        }

        const rawProfiles = localStorage.getItem(`keyora_documents_${targetUid}`);
        if (rawProfiles) {
          try {
            const parsed = JSON.parse(rawProfiles) as PersonDocumentProfile[];
            parsed.sort((a, b) => b.updatedAt - a.updatedAt);
            setProfiles(parsed);
          } catch {
            setProfiles([]);
          }
        } else {
          setProfiles([]);
        }
      }
    } catch (err) {
      console.error("Failed to load documents vault:", err);
    } finally {
      setLoading(false);
    }
  }, [targetUid, masterKey, isUnlocked, user]);

  useEffect(() => {
    let active = true;
    if (isUnlocked && masterKey && targetUid) {
      void (async () => {
        if (active) await loadDocumentsData();
      })();
    }
    return () => {
      active = false;
    };
  }, [isUnlocked, masterKey, targetUid, loadDocumentsData]);

  const addCategory = async (
    rawName: string
  ): Promise<{ success: boolean; category?: DocumentCategory; error?: string }> => {
    if (!targetUid) return { success: false, error: "Not authenticated." };
    const trimmed = rawName.trim();
    if (!trimmed) {
      return { success: false, error: "Category name cannot be empty." };
    }

    const exists = categories.some(
      (c) => c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      return { success: false, error: "This category already exists." };
    }

    const newCategory: DocumentCategory = {
      id: "cat_" + Math.random().toString(36).substring(2, 11),
      name: trimmed,
      isDefault: false,
      createdAt: Date.now(),
    };

    try {
      if (canUseFirestoreSession(user) && db) {
        await setDoc(
          doc(db, "users", targetUid, "document_categories", newCategory.id),
          newCategory
        );
      } else {
        const updated = [...categories, newCategory];
        localStorage.setItem(
          `keyora_document_categories_${targetUid}`,
          JSON.stringify(updated)
        );
      }

      setCategories((prev) => [...prev, newCategory]);
      return { success: true, category: newCategory };
    } catch (err) {
      console.error("Failed to add document category:", err);
      return { success: false, error: "Failed to save category." };
    }
  };

  const deleteCategory = async (id: string): Promise<boolean> => {
    if (!targetUid) return false;
    try {
      if (canUseFirestoreSession(user) && db) {
        await deleteDoc(doc(db, "users", targetUid, "document_categories", id));
      } else {
        const filtered = categories.filter((c) => c.id !== id);
        localStorage.setItem(
          `keyora_document_categories_${targetUid}`,
          JSON.stringify(filtered)
        );
      }
      setCategories((prev) => prev.filter((c) => c.id !== id));
      return true;
    } catch (err) {
      console.error("Failed to delete document category:", err);
      return false;
    }
  };

  const encryptDrafts = async (
    drafts: DocumentEntryDraft[],
    key: CryptoKey
  ): Promise<EncryptedDocumentEntry[]> => {
    const timestamp = Date.now();
    const encryptedEntries: EncryptedDocumentEntry[] = [];

    for (const draft of drafts) {
      const cleanDetails = draft.details.trim();
      const cleanLink = draft.driveLink?.trim() || "";
      if (!cleanDetails) continue;

      const encDetails = await encryptText(cleanDetails, key);
      let encLink: { ciphertext: string; iv: string } | null = null;
      if (cleanLink) {
        encLink = await encryptText(cleanLink, key);
      }

      encryptedEntries.push({
        id: draft.id || "doc_" + Math.random().toString(36).substring(2, 11),
        categoryId: draft.categoryId,
        categoryName: draft.categoryName,
        details: encDetails.ciphertext,
        detailsIv: encDetails.iv,
        ...(encLink
          ? { driveLink: encLink.ciphertext, driveLinkIv: encLink.iv }
          : {}),
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    return encryptedEntries;
  };

  const createPersonProfile = async (
    personName: string,
    drafts: DocumentEntryDraft[]
  ): Promise<PersonDocumentProfile | null> => {
    if (!targetUid || !masterKey) return null;
    const cleanName = personName.trim();
    if (!cleanName) return null;

    try {
      const encryptedDocuments = await encryptDrafts(drafts, masterKey);
      if (encryptedDocuments.length === 0) return null;

      const timestamp = Date.now();
      const newProfile: PersonDocumentProfile = {
        id: "person_" + Math.random().toString(36).substring(2, 11),
        personName: cleanName,
        documents: encryptedDocuments,
        createdAt: timestamp,
        updatedAt: timestamp,
      };

      if (canUseFirestoreSession(user) && db) {
        await setDoc(
          doc(db, "users", targetUid, "documents", newProfile.id),
          newProfile
        );
      } else {
        const updated = [newProfile, ...profiles];
        localStorage.setItem(
          `keyora_documents_${targetUid}`,
          JSON.stringify(updated)
        );
      }

      setProfiles((prev) => [newProfile, ...prev]);
      return newProfile;
    } catch (err) {
      console.error("Failed to create person document profile:", err);
      return null;
    }
  };

  const updatePersonProfile = async (
    profileId: string,
    personName: string,
    drafts: DocumentEntryDraft[]
  ): Promise<boolean> => {
    if (!targetUid || !masterKey) return false;
    const cleanName = personName.trim();
    if (!cleanName) return false;

    const existing = profiles.find((p) => p.id === profileId);
    if (!existing) return false;

    try {
      const encryptedDocuments = await encryptDrafts(drafts, masterKey);
      if (encryptedDocuments.length === 0) return false;

      const updatedProfile: PersonDocumentProfile = {
        ...existing,
        personName: cleanName,
        documents: encryptedDocuments,
        updatedAt: Date.now(),
      };

      if (canUseFirestoreSession(user) && db) {
        await setDoc(
          doc(db, "users", targetUid, "documents", profileId),
          updatedProfile
        );
      } else {
        const updatedList = profiles.map((p) =>
          p.id === profileId ? updatedProfile : p
        );
        localStorage.setItem(
          `keyora_documents_${targetUid}`,
          JSON.stringify(updatedList)
        );
      }

      setProfiles((prev) =>
        prev
          .map((p) => (p.id === profileId ? updatedProfile : p))
          .sort((a, b) => b.updatedAt - a.updatedAt)
      );
      return true;
    } catch (err) {
      console.error("Failed to update person document profile:", err);
      return false;
    }
  };

  const deletePersonProfile = async (profileId: string): Promise<boolean> => {
    if (!targetUid) return false;
    try {
      if (canUseFirestoreSession(user) && db) {
        await deleteDoc(doc(db, "users", targetUid, "documents", profileId));
      } else {
        const filtered = profiles.filter((p) => p.id !== profileId);
        localStorage.setItem(
          `keyora_documents_${targetUid}`,
          JSON.stringify(filtered)
        );
      }

      setProfiles((prev) => prev.filter((p) => p.id !== profileId));
      return true;
    } catch (err) {
      console.error("Failed to delete person profile:", err);
      return false;
    }
  };

  const decryptValue = useCallback(
    async (ciphertext: string, iv: string): Promise<string | null> => {
      if (!masterKey || !ciphertext || !iv) return null;
      try {
        return await decryptText(ciphertext, iv, masterKey);
      } catch (err) {
        console.error("Failed to decrypt document field:", err);
        return null;
      }
    },
    [masterKey]
  );

  const decryptProfileForEdit = useCallback(
    async (profile: PersonDocumentProfile): Promise<DocumentEntryDraft[]> => {
      const drafts: DocumentEntryDraft[] = [];
      for (const entry of profile.documents) {
        const details = (await decryptValue(entry.details, entry.detailsIv)) || "";
        const driveLink =
          entry.driveLink && entry.driveLinkIv
            ? (await decryptValue(entry.driveLink, entry.driveLinkIv)) || ""
            : "";
        drafts.push({
          id: entry.id,
          categoryId: entry.categoryId,
          categoryName: entry.categoryName,
          details,
          driveLink,
        });
      }
      return drafts;
    },
    [decryptValue]
  );

  const activeCategories = useMemo(
    () => (isUnlocked ? categories : []),
    [isUnlocked, categories]
  );

  const activeProfiles = useMemo(
    () => (isUnlocked ? profiles : []),
    [isUnlocked, profiles]
  );

  const filteredProfiles = useMemo(() => {
    if (!searchQuery.trim()) return activeProfiles;
    const q = searchQuery.toLowerCase();
    return activeProfiles.filter(
      (profile) =>
        profile.personName.toLowerCase().includes(q) ||
        profile.documents.some((docItem) =>
          docItem.categoryName.toLowerCase().includes(q)
        )
    );
  }, [activeProfiles, searchQuery]);

  return (
    <DocumentContext.Provider
      value={{
        categories: activeCategories,
        profiles: activeProfiles,
        filteredProfiles,
        loading,
        searchQuery,
        setSearchQuery,
        addCategory,
        deleteCategory,
        createPersonProfile,
        updatePersonProfile,
        deletePersonProfile,
        decryptValue,
        decryptProfileForEdit,
        refreshDocuments: loadDocumentsData,
      }}
    >
      {children}
    </DocumentContext.Provider>
  );
}

export const useDocuments = () => useContext(DocumentContext);
