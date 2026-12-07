import type { StdAuditEntry, StdIssue, StdSeverity, StdStatus } from '../types/std';

export interface BulkMutationResult {
  nextIssues: StdIssue[];
  changedCount: number;
  affectedSystems: string[];
}

export interface BulkDeleteResult {
  nextIssues: StdIssue[];
  deletedIssues: StdIssue[];
  nextDeletedIssueIds: string[];
}

/**
 * Keeps only selected IDs that still exist in the current visible/filtered issues list
 * so switching systems or tightening filters automatically clears invisible selections.
 */
export function pruneSelectionToVisible(
  selectedIds: string[],
  visibleIssues: Pick<StdIssue, 'id'>[]
): string[] {
  if (selectedIds.length === 0 || visibleIssues.length === 0) return [];
  const visibleSet = new Set(visibleIssues.map((i) => i.id));
  return selectedIds.filter((id) => visibleSet.has(id));
}

/**
 * Atomically updates status across all selected issues in one pass,
 * skipping issues that already hold the target status and appending an immutable auditLog entry.
 */
export function applyBulkStatusChange(
  issues: StdIssue[],
  selectedIds: string[],
  newStatus: StdStatus,
  actor: string,
  now: number = Date.now()
): BulkMutationResult {
  const idSet = new Set(selectedIds);
  if (idSet.size === 0) {
    return { nextIssues: issues, changedCount: 0, affectedSystems: [] };
  }

  let changedCount = 0;
  const affectedSystemsSet = new Set<string>();

  const nextIssues = issues.map((item, idx) => {
    if (!idSet.has(item.id) || item.status === newStatus) return item;
    changedCount += 1;
    if (item.system) affectedSystemsSet.add(item.system);

    const auditEntry: StdAuditEntry = {
      id: `aud-bulk-${now}-${idx}`,
      actor,
      action: `שינה סטטוס (פעולה מרובה) מ-"${item.status}" ל-"${newStatus}"`,
      timestamp: now
    };

    return {
      ...item,
      status: newStatus,
      auditLog: [...(item.auditLog || []), auditEntry],
      updatedAt: now
    };
  });

  return {
    nextIssues,
    changedCount,
    affectedSystems: Array.from(affectedSystemsSet)
  };
}

/**
 * Atomically updates urgency/severity across all selected issues in one pass,
 * skipping issues already at the target severity and appending an immutable auditLog entry.
 */
export function applyBulkSeverityChange(
  issues: StdIssue[],
  selectedIds: string[],
  newSeverity: StdSeverity,
  actor: string,
  now: number = Date.now()
): BulkMutationResult {
  const idSet = new Set(selectedIds);
  if (idSet.size === 0) {
    return { nextIssues: issues, changedCount: 0, affectedSystems: [] };
  }

  let changedCount = 0;
  const affectedSystemsSet = new Set<string>();

  const nextIssues = issues.map((item, idx) => {
    const currentSev = item.severity || 'בינונית';
    if (!idSet.has(item.id) || currentSev === newSeverity) return item;
    changedCount += 1;
    if (item.system) affectedSystemsSet.add(item.system);

    const auditEntry: StdAuditEntry = {
      id: `aud-bulk-sev-${now}-${idx}`,
      actor,
      action: `שינה דחיפות (פעולה מרובה) מ-"${currentSev}" ל-"${newSeverity}"`,
      timestamp: now
    };

    return {
      ...item,
      severity: newSeverity,
      auditLog: [...(item.auditLog || []), auditEntry],
      updatedAt: now
    };
  });

  return {
    nextIssues,
    changedCount,
    affectedSystems: Array.from(affectedSystemsSet)
  };
}

/**
 * Atomically deletes all selected issues in one pass and records tombstones for cloud sync.
 */
export function applyBulkDeleteIssues(
  issues: StdIssue[],
  selectedIds: string[],
  existingDeletedIds: string[] = []
): BulkDeleteResult {
  const idSet = new Set(selectedIds);
  if (idSet.size === 0) {
    return {
      nextIssues: issues,
      deletedIssues: [],
      nextDeletedIssueIds: existingDeletedIds
    };
  }

  const deletedIssues: StdIssue[] = [];
  const nextIssues: StdIssue[] = [];

  for (const iss of issues) {
    if (idSet.has(iss.id)) {
      deletedIssues.push(iss);
    } else {
      nextIssues.push(iss);
    }
  }

  const nextDeletedIssueIds = Array.from(
    new Set([...existingDeletedIds, ...deletedIssues.map((i) => i.id)])
  );

  return {
    nextIssues,
    deletedIssues,
    nextDeletedIssueIds
  };
}
