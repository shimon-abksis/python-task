import type { StdIssue, SystemChatMessage } from '../types/std';

export interface WorkspaceImageStats {
  driveImagesTotalCount: number;
  driveImagesIssuesCount: number;
  driveImagesChatsCount: number;
  inlineBase64ImageCount: number;
  inlineBase64Bytes: number;
}

function isInlineBase64Media(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    (value.startsWith('data:image/') || value.startsWith('data:video/'))
  );
}

export function isInlineBase64Image(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('data:image/');
}

export function isRemoteDriveImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || isInlineBase64Media(trimmed)) return false;
  return /^https?:\/\//i.test(trimmed);
}

/**
 * Computes exact counts of images hosted on Google Drive (remote URLs) vs inline Base64 images
 * across all issues, issue comments, and system chat messages.
 */
export function computeWorkspaceImageStats(
  issues: StdIssue[] | undefined | null,
  chatsBySystem: Record<string, SystemChatMessage[]> | undefined | null
): WorkspaceImageStats {
  let driveImagesIssuesCount = 0;
  let driveImagesChatsCount = 0;
  let inlineBase64ImageCount = 0;
  let inlineBase64Bytes = 0;

  for (const list of Object.values(chatsBySystem || {})) {
    for (const m of list || []) {
      if (m?.deletedAt) continue;
      for (const sc of m.screenshots || []) {
        if (isInlineBase64Media(sc)) {
          inlineBase64ImageCount += 1;
          inlineBase64Bytes += sc.length;
        } else if (isRemoteDriveImageUrl(sc)) {
          driveImagesChatsCount += 1;
        }
      }
    }
  }

  for (const iss of issues || []) {
    for (const sc of iss.screenshots || []) {
      if (isInlineBase64Media(sc)) {
        inlineBase64ImageCount += 1;
        inlineBase64Bytes += sc.length;
      } else if (isRemoteDriveImageUrl(sc)) {
        driveImagesIssuesCount += 1;
      }
    }
    for (const c of iss.comments || []) {
      if (!c?.screenshot) continue;
      if (isInlineBase64Media(c.screenshot)) {
        inlineBase64ImageCount += 1;
        inlineBase64Bytes += c.screenshot.length;
      } else if (isRemoteDriveImageUrl(c.screenshot)) {
        driveImagesIssuesCount += 1;
      }
    }
  }

  return {
    driveImagesTotalCount: driveImagesIssuesCount + driveImagesChatsCount,
    driveImagesIssuesCount,
    driveImagesChatsCount,
    inlineBase64ImageCount,
    inlineBase64Bytes
  };
}
