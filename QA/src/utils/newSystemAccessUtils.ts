import type { TeamMember } from './teamMembers';

/**
 * Returns true if this team member ALREADY has automatic access to any newly created system:
 * - Admins / Super-Admins ALWAYS have full access.
 * - Non-admin members without a restricted `allowedSystems` array (undefined or empty)
 *   have unrestricted "All Systems" access and MUST NOT be converted to a restricted list!
 */
export function hasAutomaticSystemAccess(member: TeamMember): boolean {
  if (member.role === 'admin' || member.isSuperAdmin) return true;
  if (!Array.isArray(member.allowedSystems) || member.allowedSystems.length === 0) return true;
  return false;
}

export function getAutomaticAccessReason(member: TeamMember): string {
  if (member.role === 'admin' || member.isSuperAdmin) return 'מנהל מערכת';
  return 'גישה לכל המערכות';
}

export interface GrantNewSystemAccessResult {
  updatedMembers: TeamMember[];
  grantedCount: number;
  grantedNames: string[];
}

/**
 * Grants access to `newSystemName` ONLY for explicitly selected restricted members,
 * strictly preserving all previously assigned systems and NEVER modifying auto-access members.
 */
export function grantNewSystemAccessToMembers(
  members: TeamMember[],
  newSystemName: string,
  selectedMemberIds: string[]
): GrantNewSystemAccessResult {
  const cleanSys = newSystemName.trim();
  const selectedSet = new Set(selectedMemberIds);
  if (!cleanSys || selectedSet.size === 0) {
    return { updatedMembers: members, grantedCount: 0, grantedNames: [] };
  }

  let grantedCount = 0;
  const grantedNames: string[] = [];

  const updatedMembers = members.map((member) => {
    if (!selectedSet.has(member.id)) return member;
    // Never narrow or mutate members who already have automatic full access!
    if (hasAutomaticSystemAccess(member)) return member;

    const currentAllowed = member.allowedSystems || [];
    if (currentAllowed.includes(cleanSys)) return member;

    grantedCount += 1;
    grantedNames.push(member.fullName);
    return {
      ...member,
      allowedSystems: [...currentAllowed, cleanSys]
    };
  });

  return { updatedMembers, grantedCount, grantedNames };
}
