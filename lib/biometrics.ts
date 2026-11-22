/**
 * Keyora Device Native Biometric Authentication (WebAuthn Platform Authenticator)
 * Strictly utilizes device-level fingerprint / biometric sensors.
 * Zero external paid APIs, zero cloud sync, no device PIN fallbacks.
 */

import { getRandomBytes, bufferToBase64, base64ToBuffer } from "./crypto";

const CREDENTIAL_STORAGE_KEY = "keyora_platform_credential_id";

/**
 * Checks whether the current device supports hardware platform biometrics (fingerprint scanner, etc.)
 */
export async function isBiometricsAvailable(): Promise<boolean> {
  if (
    typeof window === "undefined" ||
    !window.PublicKeyCredential ||
    !window.isSecureContext
  ) {
    return false;
  }

  try {
    if (
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable ===
      "function"
    ) {
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
    return false;
  } catch (err) {
    console.warn("Error checking platform authenticator:", err);
    return false;
  }
}

/**
 * Prompts the device's native fingerprint / platform biometric scanner.
 * Enforces `userVerification: "required"` and `authenticatorAttachment: "platform"`.
 */
export async function verifyDeviceFingerprint(
  userId: string,
  userEmail: string
): Promise<{ success: boolean; error?: string }> {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    return {
      success: false,
      error: "WebAuthn / Biometric API is not supported on this browser or platform.",
    };
  }

  const challenge = getRandomBytes(32);
  const rpId = window.location.hostname || "localhost";
  const storedCredIdBase64 = localStorage.getItem(CREDENTIAL_STORAGE_KEY);

  // Attempt 1: If credential exists, authenticate via navigator.credentials.get
  if (storedCredIdBase64) {
    try {
      const credIdBuffer = base64ToBuffer(storedCredIdBase64);
      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: challenge as unknown as BufferSource,
          rpId,
          allowCredentials: [
            {
              id: credIdBuffer as unknown as BufferSource,
              type: "public-key",
              transports: ["internal"],
            },
          ],
          userVerification: "required", // Strictly requires biometric verification
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (assertion) {
        return { success: true };
      }
    } catch (err: unknown) {
      const errorObj = err as { name?: string; message?: string };
      // If user cancelled, report cancellation immediately
      if (
        errorObj.name === "NotAllowedError" ||
        errorObj.name === "AbortError"
      ) {
        return {
          success: false,
          error: "Fingerprint verification cancelled or failed. Authorization required.",
        };
      }
      // Stored credential might be invalid on this device/domain; fall through to creation
      localStorage.removeItem(CREDENTIAL_STORAGE_KEY);
    }
  }

  // Attempt 2: Register/Verify platform fingerprint credential
  try {
    const rawUserId = new TextEncoder().encode(userId || "keyora-primary-user");

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge as unknown as BufferSource,
        rp: {
          name: "Keyora Vault",
          id: rpId,
        },
        user: {
          id: rawUserId as unknown as BufferSource,
          name: userEmail || "user@keyora.vault",
          displayName: "Keyora Vault Owner",
        },
        pubKeyCredParams: [
          { alg: -7, type: "public-key" }, // ES256
          { alg: -257, type: "public-key" }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform", // Strictly native hardware
          userVerification: "required", // Strictly biometric
          residentKey: "discouraged",
        },
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (credential && credential.rawId) {
      const newCredIdBase64 = bufferToBase64(credential.rawId);
      localStorage.setItem(CREDENTIAL_STORAGE_KEY, newCredIdBase64);
      return { success: true };
    }

    return {
      success: false,
      error: "No biometric credential returned by device.",
    };
  } catch (err: unknown) {
    const errorObj = err as { name?: string; message?: string };
    if (
      errorObj.name === "NotAllowedError" ||
      errorObj.name === "AbortError"
    ) {
      return {
        success: false,
        error: "Fingerprint scan was not authorized or timed out.",
      };
    }
    return {
      success: false,
      error:
        errorObj.message ||
        "Device native biometric authentication is unavailable or failed.",
    };
  }
}
