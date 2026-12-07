import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Code,
  Layers,
  Search,
  ShieldCheck,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { FirebaseUserProfile } from '../types/std';
import { TeamMember } from '../utils/teamMembers';
import { syncService } from '../services/syncService';
import { useModalUx } from '../utils/modalViewportAndBack';
import {
  getAutomaticAccessReason,
  hasAutomaticSystemAccess
} from '../utils/newSystemAccessUtils';

export interface NewSystemAccessModalProps {
  systemName: string;
  teamMembers: TeamMember[];
  onGrantAccess: (selectedMemberIds: string[]) => void;
  onClose: () => void;
}

export const NewSystemAccessModal: React.FC<NewSystemAccessModalProps> = ({
  systemName,
  teamMembers,
  onGrantAccess,
  onClose
}) => {
  const [stage, setStage] = useState<'prompt' | 'assign'>('prompt');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [userProfiles, setUserProfiles] = useState<FirebaseUserProfile[]>([]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Body scroll lock + closes cleanly on phone Back button / swipe-back
  useModalUx(true, onClose);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (stage !== 'assign') return;
    const raf = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
    if (syncService.isFirebaseAuthRequired()) {
      syncService
        .fetchAdminUserProfiles()
        .then((list) => setUserProfiles(list || []))
        .catch(() => {});
    }
    return () => cancelAnimationFrame(raf);
  }, [stage]);

  const emailLookup = useMemo(() => {
    const byUid = new Map<string, string>();
    const byName = new Map<string, string>();
    for (const p of userProfiles) {
      if (!p.email) continue;
      if (p.uid) byUid.set(p.uid, p.email);
      if (p.fullName) byName.set(p.fullName.trim().toLowerCase(), p.email);
    }
    return { byUid, byName };
  }, [userProfiles]);

  const getMemberEmail = (member: TeamMember): string => {
    if (member.uid && emailLookup.byUid.has(member.uid)) {
      return emailLookup.byUid.get(member.uid) || '';
    }
    return emailLookup.byName.get(member.fullName.trim().toLowerCase()) || '';
  };

  const getRoleLabel = (member: TeamMember): string => {
    if (member.role === 'admin' || member.isSuperAdmin) return 'מנהל מערכת';
    if (member.role === 'dev') return 'צוות פיתוח';
    return 'בודק QA';
  };

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = teamMembers.filter((m) => {
      if (!q) return true;
      const email = getMemberEmail(m).toLowerCase();
      const roleHe = getRoleLabel(m).toLowerCase();
      const roleEn = (m.role || '').toLowerCase();
      return (
        m.fullName.toLowerCase().includes(q) ||
        email.includes(q) ||
        roleHe.includes(q) ||
        roleEn.includes(q)
      );
    });
    // Show selectable (restricted) members first so admin sees immediately who needs access!
    return [...list].sort((a, b) => {
      const aAuto = hasAutomaticSystemAccess(a) ? 1 : 0;
      const bAuto = hasAutomaticSystemAccess(b) ? 1 : 0;
      if (aAuto !== bAuto) return aAuto - bAuto;
      return a.fullName.localeCompare(b.fullName, 'he');
    });
  }, [teamMembers, searchQuery, emailLookup]);

  const selectableVisibleIds = useMemo(
    () =>
      filteredMembers
        .filter(
          (m) =>
            !hasAutomaticSystemAccess(m) && !(m.allowedSystems || []).includes(systemName)
        )
        .map((m) => m.id),
    [filteredMembers, systemName]
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const toggleMember = (memberId: string) => {
    setSelectedIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId]
    );
  };

  const handleSelectAllVisible = () => {
    setSelectedIds((prev) => Array.from(new Set([...prev, ...selectableVisibleIds])));
  };

  const handleClearSelection = () => {
    setSelectedIds([]);
  };

  // Stage 1: Clean Confirmation Prompt
  if (stage === 'prompt') {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none"
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-label="המערכת נוצרה בהצלחה"
        onClick={onClose}
      >
        <div
          className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden modal-card-safe flex flex-col animate-in fade-in zoom-in-95 duration-150"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 pt-5 pb-4 flex items-start justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                  מערכת חדשה נוצרה בהצלחה
                </h3>
                <span className="inline-flex items-center gap-1 mt-0.5 text-xs font-bold text-blue-600 dark:text-sky-400 bidi-isolate">
                  <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{systemName}</span>
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="סגור"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="px-5 pb-5 min-h-0 overflow-y-auto modal-scroll-area">
            <p className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
              המערכת &apos;<strong className="text-slate-900 dark:text-white bidi-isolate">{systemName}</strong>&apos; נוצרה בהצלחה — האם תרצה לתת הרשאות גישה לחברי צוות למערכת החדשה?
            </p>
          </div>

          <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer transition-colors"
            >
              סגור
            </button>
            <button
              type="button"
              onClick={() => setStage('assign')}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-extrabold cursor-pointer transition-colors shadow-sm"
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>אישור</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Stage 2: Focused Team Access Checklist Modal
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label={`הענקת הרשאות גישה למערכת ${systemName}`}
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden modal-card-safe flex flex-col animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-gradient-to-l from-slate-950 via-blue-950 to-slate-900 text-white border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-black truncate">
                הענקת הרשאות גישה למערכת החדשה
              </h3>
            </div>
            <div className="text-xs text-sky-200/90 mt-0.5 truncate bidi-isolate">
              מערכת: <strong>{systemName}</strong>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0 transition-colors"
            aria-label="סגור"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Search + Bulk Select Controls */}
        <div className="px-4 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 space-y-2.5 shrink-0">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="חיפוש חבר צוות לפי שם, מייל או תפקיד..."
              aria-label="חיפוש חבר צוות"
              className="w-full pr-9 pl-8 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 rtl-safe"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                aria-label="נקה חיפוש"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              {selectableVisibleIds.length > 0
                ? `${selectableVisibleIds.length} חברי צוות מוגבלי מערכות זמינים לשיוך`
                : 'לכל חברי הצוות המוצגים כבר קיימת גישה למערכת זו'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleSelectAllVisible}
                disabled={selectableVisibleIds.length === 0}
                className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/15 hover:bg-blue-100 dark:hover:bg-blue-500/25 text-blue-700 dark:text-sky-300 font-bold disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
              >
                סמן הכל
              </button>
              <button
                type="button"
                onClick={handleClearSelection}
                disabled={selectedIds.length === 0}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors"
              >
                נקה
              </button>
            </div>
          </div>
        </div>

        {/* Team Members Checklist */}
        <div className="flex-1 min-h-0 overflow-y-auto modal-scroll-area p-3 space-y-1.5 max-h-[54dvh]">
          {filteredMembers.length === 0 ? (
            <div className="py-10 text-center text-xs font-semibold text-slate-400 dark:text-slate-500">
              לא נמצאו חברי צוות תואמים לחיפוש
            </div>
          ) : (
            filteredMembers.map((member) => {
              const isAuto = hasAutomaticSystemAccess(member);
              const alreadyHasExplicit = !isAuto && (member.allowedSystems || []).includes(systemName);
              const isChecked = isAuto || alreadyHasExplicit || selectedSet.has(member.id);
              const email = getMemberEmail(member);
              const roleLabel = getRoleLabel(member);

              return (
                <label
                  key={member.id}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border transition-colors ${
                    isAuto || alreadyHasExplicit
                      ? 'bg-slate-50/80 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 cursor-default'
                      : isChecked
                      ? 'bg-blue-50/80 dark:bg-blue-500/15 border-blue-300 dark:border-blue-500/40 cursor-pointer'
                      : 'bg-white dark:bg-slate-900/70 hover:bg-slate-50 dark:hover:bg-slate-800/70 border-slate-200/80 dark:border-slate-800 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={isAuto || alreadyHasExplicit}
                      onChange={() => toggleMember(member.id)}
                      aria-label={`אשר גישה ל-${member.fullName}`}
                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-blue-600 disabled:opacity-60 cursor-pointer disabled:cursor-default shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100 truncate rtl-safe">
                          {member.fullName}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                            member.role === 'admin' || member.isSuperAdmin
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                              : member.role === 'dev'
                              ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300'
                              : 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300'
                          }`}
                        >
                          {member.role === 'admin' || member.isSuperAdmin ? (
                            <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                          ) : member.role === 'dev' ? (
                            <Code className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <UserCheck className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>{roleLabel}</span>
                        </span>
                      </div>
                      {email && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono truncate mt-0.5" dir="ltr">
                          {email}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isAuto ? (
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 text-[10px] font-extrabold whitespace-nowrap"
                        title={getAutomaticAccessReason(member)}
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                        <span>גישה אוטומטית</span>
                      </span>
                    ) : alreadyHasExplicit ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 text-[10px] font-bold whitespace-nowrap">
                        כבר משויך
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums whitespace-nowrap">
                        {(member.allowedSystems || []).length} מערכות
                      </span>
                    )}
                  </div>
                </label>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            {selectedIds.length > 0
              ? `נבחרו ${selectedIds.length} חברי צוות`
              : 'לא נבחרו חברי צוות נוספים'}
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer transition-colors"
            >
              סגור
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0}
              onClick={() => onGrantAccess(selectedIds)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-45 disabled:pointer-events-none text-white text-xs font-extrabold cursor-pointer transition-colors shadow-sm"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>שמור הרשאות</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
