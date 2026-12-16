/**
 * Google Drive URL sanitization and direct-download helper utilities.
 * Ensures only safe HTTP/HTTPS URLs are opened or downloaded.
 */

export function normalizeAndValidateUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(withProtocol);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Extracts a Google Drive file ID from common share/view URL formats.
 */
export function extractGoogleDriveFileId(url: string): {
  fileId: string;
  docType?: "document" | "spreadsheets" | "presentation";
} | null {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();

    if (host === "drive.google.com" || host.endsWith(".drive.google.com")) {
      // Matches /file/d/<ID>/view or /file/d/<ID>/edit
      const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (fileMatch?.[1]) {
        return { fileId: fileMatch[1] };
      }

      // Matches /open?id=<ID> or /uc?id=<ID>
      const idParam = parsed.searchParams.get("id");
      if (idParam && /^[a-zA-Z0-9_-]+$/.test(idParam)) {
        return { fileId: idParam };
      }
    }

    if (host === "docs.google.com") {
      const docsMatch = parsed.pathname.match(
        /\/(document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/
      );
      if (docsMatch?.[1] && docsMatch?.[2]) {
        return {
          docType: docsMatch[1] as "document" | "spreadsheets" | "presentation",
          fileId: docsMatch[2],
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Converts a standard Google Drive view/share URL into a direct download URL.
 * Falls back to the original safe URL for non-Drive links.
 */
export function getDirectDownloadUrl(rawUrl: string): string | null {
  const safeUrl = normalizeAndValidateUrl(rawUrl);
  if (!safeUrl) return null;

  const driveInfo = extractGoogleDriveFileId(safeUrl);
  if (!driveInfo) {
    return safeUrl;
  }

  if (driveInfo.docType === "document") {
    return `https://docs.google.com/document/d/${driveInfo.fileId}/export?format=pdf`;
  }
  if (driveInfo.docType === "spreadsheets") {
    return `https://docs.google.com/spreadsheets/d/${driveInfo.fileId}/export?format=xlsx`;
  }
  if (driveInfo.docType === "presentation") {
    return `https://docs.google.com/presentation/d/${driveInfo.fileId}/export?format=pdf`;
  }

  return `https://drive.google.com/uc?export=download&id=${driveInfo.fileId}`;
}

/**
 * Opens a sanitized document URL in a new browser tab.
 */
export function openDocumentLink(rawUrl: string): boolean {
  const safeUrl = normalizeAndValidateUrl(rawUrl);
  if (!safeUrl) return false;
  window.open(safeUrl, "_blank", "noopener,noreferrer");
  return true;
}

/**
 * Initiates a direct file download for the given document URL.
 */
export function triggerDocumentDownload(
  rawUrl: string,
  suggestedFilename?: string
): boolean {
  const downloadUrl = getDirectDownloadUrl(rawUrl);
  if (!downloadUrl) return false;

  const link = document.createElement("a");
  link.href = downloadUrl;
  if (suggestedFilename) {
    link.download = suggestedFilename;
  }
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
