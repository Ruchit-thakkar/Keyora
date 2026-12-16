/**
 * Keyora Device Native Biometric & Platform PIN Authentication (WebAuthn API)
 * Strictly utilizes OS-level platform authenticators:
 * - Mobile (Android/iOS): Native Fingerprint / Face ID / Biometrics
 * - Desktop/Laptop (Windows/macOS): Windows Hello / Touch ID / Device PIN
 * Zero custom biometric templates stored anywhere.
 */

import { getRandomBytes, bufferToBase64, base64ToBuffer } from "./crypto";

const CREDENTIAL_STORAGE_KEY = "keyora_platform_credential_id";
const VAULT_PASSKEY_PREFIX = "keyora_vault_passkey_";

export interface StoredVaultPasskey {
  credentialId: string; // Base64 rawId
  createdAt: number;
  deviceLabel: string;
}

/**
 * Encodes bytes to Base64URL without padding (for WebAuthn clientDataJSON challenge matching).
 */
function bufferToBase64Url(buffer: ArrayBuffer | Uint8Array): string {
  return bufferToBase64(buffer)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Validates that the current hostname is usable as a WebAuthn RP ID.
 * IP addresses (e.g. 127.0.0.1, 192.168.x.x) are disallowed by the WebAuthn spec.
 */
function validateWebAuthnEnvironment(): {
  ok: boolean;
  rpId?: string;
  error?: string;
} {
  if (typeof window === "undefined" || !window.PublicKeyCredential) {
    return {
      ok: false,
      error: "WebAuthn is not supported in this browser.",
    };
  }

  const host = window.location.hostname || "";
  const isIpAddress =
    /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(":");

  if (isIpAddress) {
    return {
      ok: false,
      error: `WebAuthn cannot run on an IP address (${host}). Open the app using http://localhost:${window.location.port || "3000"} or an HTTPS domain.`,
    };
  }

  if (!window.isSecureContext) {
    return {
      ok: false,
      error: "Device biometric / PIN unlock requires HTTPS or http://localhost.",
    };
  }

  return { ok: true, rpId: host || "localhost" };
}

function formatWebAuthnError(err: unknown, context: "register" | "verify"): {
  cancelled: boolean;
  message: string;
} {
  const errorObj = err as { name?: string; message?: string };
  const rawMsg = errorObj?.message || "";
  const lower = rawMsg.toLowerCase();

  if (errorObj?.name === "NotAllowedError" || errorObj?.name === "AbortError") {
    if (lower.includes("credential manager") || lower.includes("unknown error")) {
      return {
        cancelled: false,
        message:
          "OS Credential Manager could not complete the request. Ensure a Windows Hello PIN / Fingerprint or device lock is configured, open via http://localhost (or HTTPS), and avoid embedded/Guest browser windows.",
      };
    }
    return {
      cancelled: true,
      message:
        context === "register"
          ? "Device registration was cancelled or timed out."
          : "Device verification cancelled. You can retry or enter your Master PIN.",
    };
  }

  if (
    errorObj?.name === "UnknownError" ||
    lower.includes("credential manager") ||
    lower.includes("unknown error")
  ) {
    return {
      cancelled: false,
      message:
        "Your OS Credential Manager could not complete biometric/PIN verification. Make sure a Windows Hello PIN/Fingerprint or device screen lock is enabled in OS Settings and you are in a standard browser window.",
    };
  }

  if (errorObj?.name === "SecurityError") {
    return {
      cancelled: false,
      message:
        "WebAuthn security check failed. Make sure you are accessing the app via http://localhost or HTTPS.",
    };
  }

  if (errorObj?.name === "InvalidStateError") {
    return {
      cancelled: false,
      message:
        "Stored device credential did not match this authenticator. Try disabling and re-enabling Device Unlock in Settings.",
    };
  }

  return {
    cancelled: false,
    message:
      rawMsg ||
      (context === "register"
        ? "Unable to register device biometric / PIN authenticator."
        : "Device verification failed. Please unlock with your Master PIN."),
  };
}

/**
 * Returns a human-friendly label describing the current device's native prompt.
 */
export function getPlatformDeviceHint(): {
  isMobile: boolean;
  label: string;
  shortLabel: string;
} {
  if (typeof navigator === "undefined") {
    return {
      isMobile: false,
      label: "Fingerprint / Device PIN",
      shortLabel: "Device Unlock",
    };
  }

  const ua = navigator.userAgent || "";
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua);
  const isMac = /Macintosh|Mac OS X/i.test(ua);
  const isWindows = /Windows/i.test(ua);

  if (isMobile) {
    return {
      isMobile: true,
      label: "Fingerprint / Biometrics",
      shortLabel: "Biometric Unlock",
    };
  }
  if (isWindows) {
    return {
      isMobile: false,
      label: "Windows Hello / Fingerprint / PIN",
      shortLabel: "Windows Hello",
    };
  }
  if (isMac) {
    return {
      isMobile: false,
      label: "Touch ID / Device Password",
      shortLabel: "Touch ID",
    };
  }

  return {
    isMobile: false,
    label: "Fingerprint / Device PIN",
    shortLabel: "Device Unlock",
  };
}

/**
 * Checks whether the current device supports hardware/OS platform authenticators
 * (Mobile Biometrics, Windows Hello, Touch ID).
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
 * Returns stored WebAuthn public credential info for a given user's Vault, if registered on this device.
 */
export function getVaultPasskeyInfo(uid: string): StoredVaultPasskey | null {
  if (typeof window === "undefined" || !uid) return null;
  try {
    const raw = localStorage.getItem(`${VAULT_PASSKEY_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredVaultPasskey>;
    if (!parsed.credentialId) return null;
    return {
      credentialId: parsed.credentialId,
      createdAt: parsed.createdAt || Date.now(),
      deviceLabel: parsed.deviceLabel || getPlatformDeviceHint().shortLabel,
    };
  } catch {
    return null;
  }
}

export function isVaultPasskeyRegistered(uid: string): boolean {
  return getVaultPasskeyInfo(uid) !== null;
}

export function removeVaultPasskey(uid: string): void {
  if (typeof window === "undefined" || !uid) return;
  localStorage.removeItem(`${VAULT_PASSKEY_PREFIX}${uid}`);
}

/**
 * Registers the current device's native platform authenticator (WebAuthn)
 * for unlocking the user's Vault. Only stores the public credential ID locally.
 */
export async function registerVaultPasskey(
  userId: string,
  userEmail: string
): Promise<{ success: boolean; error?: string }> {
  const env = validateWebAuthnEnvironment();
  if (!env.ok || !env.rpId) {
    return { success: false, error: env.error };
  }

  const available = await isBiometricsAvailable();
  if (!available) {
    return {
      success: false,
      error:
        "No compatible platform biometric or device PIN authenticator was detected on this device.",
    };
  }

  try {
    const challenge = getRandomBytes(32);
    const rawUserId = new TextEncoder()
      .encode(userId || "keyora-primary-user")
      .slice(0, 64);
    const hint = getPlatformDeviceHint();

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge as unknown as BufferSource,
        rp: {
          name: "Keyora Vault",
          id: env.rpId,
        },
        user: {
          id: rawUserId as unknown as BufferSource,
          name: userEmail || "user@keyora.vault",
          displayName: userEmail || "Keyora Vault Owner",
        },
        pubKeyCredParams: [
          { alg: -7, type: "public-key" }, // ES256
          { alg: -257, type: "public-key" }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "discouraged",
          requireResidentKey: false,
        },
        attestation: "none",
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (credential && credential.rawId) {
      const record: StoredVaultPasskey = {
        credentialId: bufferToBase64(credential.rawId),
        createdAt: Date.now(),
        deviceLabel: hint.shortLabel,
      };
      localStorage.setItem(
        `${VAULT_PASSKEY_PREFIX}${userId}`,
        JSON.stringify(record)
      );
      return { success: true };
    }

    return {
      success: false,
      error: "No credential was returned by the device.",
    };
  } catch (err: unknown) {
    const formatted = formatWebAuthnError(err, "register");
    return {
      success: false,
      error: formatted.message,
    };
  }
}

/**
 * Authenticates the user using the current device's registered platform authenticator
 * (Mobile Biometrics / Windows Hello / Touch ID) via navigator.credentials.get().
 */
export async function authenticateVaultPasskey(
  userId: string
): Promise<{ success: boolean; cancelled?: boolean; error?: string }> {
  const env = validateWebAuthnEnvironment();
  if (!env.ok || !env.rpId) {
    return { success: false, error: env.error };
  }

  const stored = getVaultPasskeyInfo(userId);
  if (!stored) {
    return {
      success: false,
      error: "This device is not yet registered for biometric / PIN unlock.",
    };
  }

  try {
    const challenge = getRandomBytes(32);
    const expectedChallenge = bufferToBase64Url(challenge);
    const credIdBuffer = base64ToBuffer(stored.credentialId);

    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge: challenge as unknown as BufferSource,
        rpId: env.rpId,
        allowCredentials: [
          {
            id: credIdBuffer as unknown as BufferSource,
            type: "public-key",
          },
        ],
        userVerification: "required",
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return {
        success: false,
        cancelled: true,
        error: "Device verification did not complete.",
      };
    }

    const response = assertion.response as AuthenticatorAssertionResponse;

    // Validate clientDataJSON type & challenge match
    const clientDataText = new TextDecoder().decode(response.clientDataJSON);
    const clientData = JSON.parse(clientDataText) as {
      type?: string;
      challenge?: string;
    };

    if (
      clientData.type !== "webauthn.get" ||
      clientData.challenge !== expectedChallenge
    ) {
      return {
        success: false,
        error: "WebAuthn challenge verification failed.",
      };
    }

    // Validate AuthenticatorData flags: UP (bit 0 = 0x01) and UV (bit 2 = 0x04)
    const authData = new Uint8Array(response.authenticatorData);
    if (authData.byteLength < 37) {
      return {
        success: false,
        error: "Invalid authenticator data returned.",
      };
    }
    const flags = authData[32];
    const userPresent = (flags & 0x01) !== 0;
    const userVerified = (flags & 0x04) !== 0;

    if (!userPresent || !userVerified) {
      return {
        success: false,
        error: "OS user verification was not confirmed.",
      };
    }

    return { success: true };
  } catch (err: unknown) {
    const formatted = formatWebAuthnError(err, "verify");
    return {
      success: false,
      cancelled: formatted.cancelled,
      error: formatted.message,
    };
  }
}

/**
 * Prompts the device's native fingerprint / platform biometric scanner for two-layer export/import.
 * Enforces `userVerification: "required"` and `authenticatorAttachment: "platform"`.
 */
export async function verifyDeviceFingerprint(
  userId: string,
  userEmail: string
): Promise<{ success: boolean; error?: string }> {
  const env = validateWebAuthnEnvironment();
  if (!env.ok || !env.rpId) {
    return { success: false, error: env.error };
  }

  const challenge = getRandomBytes(32);
  const storedCredIdBase64 = localStorage.getItem(CREDENTIAL_STORAGE_KEY);

  // Attempt 1: If credential exists, authenticate via navigator.credentials.get
  if (storedCredIdBase64) {
    try {
      const credIdBuffer = base64ToBuffer(storedCredIdBase64);
      const assertion = (await navigator.credentials.get({
        publicKey: {
          challenge: challenge as unknown as BufferSource,
          rpId: env.rpId,
          allowCredentials: [
            {
              id: credIdBuffer as unknown as BufferSource,
              type: "public-key",
            },
          ],
          userVerification: "required",
          timeout: 60000,
        },
      })) as PublicKeyCredential | null;

      if (assertion) {
        return { success: true };
      }
    } catch (err: unknown) {
      const formatted = formatWebAuthnError(err, "verify");
      if (formatted.cancelled) {
        return {
          success: false,
          error: "Fingerprint verification cancelled or failed. Authorization required.",
        };
      }
      localStorage.removeItem(CREDENTIAL_STORAGE_KEY);
    }
  }

  // Attempt 2: Register/Verify platform fingerprint credential
  try {
    const rawUserId = new TextEncoder()
      .encode(userId || "keyora-primary-user")
      .slice(0, 64);

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge as unknown as BufferSource,
        rp: {
          name: "Keyora Vault",
          id: env.rpId,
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
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "discouraged",
          requireResidentKey: false,
        },
        attestation: "none",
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
    const formatted = formatWebAuthnError(err, "register");
    return {
      success: false,
      error: formatted.message,
    };
  }
}
