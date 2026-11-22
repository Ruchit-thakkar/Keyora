/**
 * Keyora Secure Local Vault Backup & Restore Engine
 * Zero cloud sync. AES-256-GCM encrypted package.
 */

import { VaultItem, ExportVaultPackage } from "@/types";
import {
  deriveKey,
  encryptText,
  decryptText,
  generateSalt,
  bufferToHex,
} from "./crypto";

async function computeChecksum(text: string): Promise<string> {
  const enc = new TextEncoder();
  const hashBuffer = await window.crypto.subtle.digest("SHA-256", enc.encode(text));
  return bufferToHex(hashBuffer);
}

/**
 * Creates an encrypted export package of vault items protected by Master PIN.
 */
export async function createExportBackup(
  items: VaultItem[],
  masterPin: string,
  userEmail: string
): Promise<string> {
  const salt = generateSalt(16);
  // Derive key specifically for file container encryption using Master PIN
  const fileKey = await deriveKey(masterPin, `keyora_file_salt_${salt}`);

  const plaintextJson = JSON.stringify(items);
  const checksum = await computeChecksum(plaintextJson);
  const { ciphertext, iv } = await encryptText(plaintextJson, fileKey);

  const backupPackage: ExportVaultPackage = {
    version: "1.0",
    format: "keyora_vault_backup",
    exportedAt: Date.now(),
    userEmail: userEmail || "vault-owner",
    itemCount: items.length,
    payload: ciphertext,
    iv,
    salt,
    checksum,
  };

  return JSON.stringify(backupPackage, null, 2);
}

/**
 * Parses and decrypts a .keyora backup file using Master PIN.
 */
export async function parseAndDecryptBackup(
  rawContent: string,
  masterPin: string
): Promise<{ success: boolean; items?: VaultItem[]; error?: string }> {
  try {
    const parsed = JSON.parse(rawContent) as Partial<ExportVaultPackage>;

    if (
      parsed.format !== "keyora_vault_backup" ||
      !parsed.payload ||
      !parsed.iv ||
      !parsed.salt
    ) {
      return {
        success: false,
        error: "Invalid or corrupted Keyora backup file format.",
      };
    }

    const fileKey = await deriveKey(masterPin, `keyora_file_salt_${parsed.salt}`);
    let decryptedText: string;

    try {
      decryptedText = await decryptText(parsed.payload, parsed.iv, fileKey);
    } catch {
      return {
        success: false,
        error: "Incorrect Master PIN. Could not decrypt backup file.",
      };
    }

    // Verify integrity checksum
    if (parsed.checksum) {
      const computed = await computeChecksum(decryptedText);
      if (computed !== parsed.checksum) {
        return {
          success: false,
          error: "Backup integrity checksum mismatch. File may be tampered with.",
        };
      }
    }

    const items = JSON.parse(decryptedText) as VaultItem[];
    if (!Array.isArray(items)) {
      return {
        success: false,
        error: "Decrypted data does not contain valid vault items.",
      };
    }

    return { success: true, items };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to parse backup file.";
    return { success: false, error: msg };
  }
}

/**
 * Triggers a browser download of the encrypted backup file.
 */
export function downloadBackupFile(jsonString: string) {
  const dateStr = new Date().toISOString().split("T")[0];
  const filename = `keyora-vault-backup-${dateStr}.keyora`;
  const blob = new Blob([jsonString], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
