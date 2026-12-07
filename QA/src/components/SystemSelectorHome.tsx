import React from 'react';
import {
  Archive,
  ArrowLeft,
  Boxes,
  Flame,
  FolderPlus,
  Layers,
  MessageCircle,
  Plus,
  ShieldCheck,
  SlidersHorizontal
} from 'lucide-react';
import { StdIssue } from '../types/std';

interface SystemSelectorHomeProps {
  systems: string[];
  archivedSystems: string[];
  issues: StdIssue[];
  isLoadingCloud?: boolean;
  chatUnreadBySystem?: Record<string, number>;
  currentUserName: string;
  userTeamTitle: string;
  isAdmin: boolean;
  canCreateOrEdit: boolean;
  isDesktopSidebarOpen?: boolean;
  onSelectSystem: (sys: string) => void;
  onOpenSystemChat?: (sys: string) => void;
  onAddSystem: (name: string) => void;
  onManageSystem?: (name: string) => void;
  onOpenArchiveModal?: () => void;
  onOpenNewIssue?: () => void;
}

export const SystemSelectorHome: React.FC<SystemSelectorHomeProps> = ({
  systems,
  archivedSystems,
  issues,
  isLoadingCloud = false,
  chatUnreadBySystem = {},
  currentUserName,
  userTeamTitle,
  isAdmin,
  isDesktopSidebarOpen = false,
  onSelectSystem,
  onOpenSystemChat,
  onAddSystem,
  onManageSystem,
  onOpenArchiveModal
}) => {
  // Global stats calculation (scoped strictly to visible/authorized systems)
  const visibleIssues = issues.filter((i) => systems.includes(i.system));
  const criticalOpenIssues = visibleIssues.filter(
    (i) => i.severity === 'קריטית' && i.status !== 'נבדק תקין' && i.status !== 'חסום לבדיקה'
  ).length;
  const inProgressIssues = visibleIssues.filter(
    (i) => i.status === 'פתוח' || i.status === 'בטיפול' || i.status === 'ניתן לבדוק שוב'
  ).length;

  const handleAddNewSystemClick = () => {
    const name = window.prompt('הזן שם עבור מערכת חדשה:');
    if (name && name.trim()) {
      onAddSystem(name.trim());
    }
  };

  return (
    <div className="space-y-5 sm:space-y-7 max-w-6xl mx-auto py-1 sm:py-3" dir="rtl">
      {/* Concept C Tactile Sapphire Hero Banner */}
      <section
        aria-label="סקירת מצב"
        className="relative overflow-hidden rounded-[22px] sm:rounded-[26px] bg-gradient-to-bl from-[#102447] via-[#1D4ED8] to-[#0284C7] dark:from-[#0D1B36] dark:via-[#153E75] dark:to-[#075985] text-white p-5 sm:p-8 border border-white/15 shadow-[0_14px_38px_rgba(15,35,75,0.18)] dark:shadow-[0_16px_44px_rgba(0,0,0,0.45)]"
      >
        <div
          className="absolute -top-20 -right-20 w-72 h-72 rounded-full bg-sky-300/15 blur-3xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-blue-300/15 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-sky-100 text-[11px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-200" aria-hidden="true" />
              <span>{userTeamTitle}</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-black tracking-tight text-white">
              שלום {currentUserName}
            </h1>
            <p className="text-xs sm:text-sm text-sky-100/90 max-w-xl leading-relaxed">
              בחר מערכת להמשך בקרת האיכות, מעקב סטטוסים ודיווח תקלות בזמן אמת.
            </p>
          </div>

          {/* Crisp Glass Stats Strip */}
          <div className="grid grid-cols-3 gap-2.5 shrink-0 tabular-nums">
            <div className="bg-white/12 backdrop-blur-md rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 border border-white/15 text-center min-w-[78px] sm:min-w-[96px]">
              <div className="text-[11px] text-sky-100/85 font-semibold">מערכות</div>
              <div className="text-lg sm:text-2xl font-black font-mono mt-0.5 text-white">
                {systems.length}
              </div>
            </div>

            <div className="bg-white/12 backdrop-blur-md rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 border border-white/15 text-center min-w-[78px] sm:min-w-[96px]">
              <div className="text-[11px] text-sky-100/85 font-semibold">בטיפול</div>
              <div className="text-lg sm:text-2xl font-black font-mono mt-0.5 text-amber-200">
                {inProgressIssues}
              </div>
            </div>

            <div className="bg-white/12 backdrop-blur-md rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 border border-white/15 text-center min-w-[78px] sm:min-w-[96px]">
              <div className="text-[11px] text-sky-100/85 font-semibold">קריטיות</div>
              <div className="text-lg sm:text-2xl font-black font-mono mt-0.5 text-rose-200">
                {criticalOpenIssues}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section Header */}
      <div className="flex items-center justify-between gap-3 px-0.5">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Boxes className="w-5 h-5 text-blue-600 dark:text-sky-400" aria-hidden="true" />
            <span>המערכות שלך</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            לחץ על מערכת לפתיחת לוח התקלות או פתח את צ׳אט הצוות שלה
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && archivedSystems.length > 0 && onOpenArchiveModal && (
            <button
              type="button"
              onClick={onOpenArchiveModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-white/85 dark:bg-slate-900/85 hover:bg-amber-50 dark:hover:bg-amber-950/50 border border-slate-200/90 dark:border-slate-700/80 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span className="hidden sm:inline">ארכיון</span>
              <span className="font-mono tabular-nums text-[11px] text-amber-700 dark:text-amber-300">
                {archivedSystems.length}
              </span>
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={handleAddNewSystemClick}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 dark:bg-sky-500 dark:hover:bg-sky-400 text-white dark:text-slate-950 text-xs font-extrabold transition-colors shadow-sm cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" aria-hidden="true" />
              <span>הוספת מערכת</span>
            </button>
          )}
        </div>
      </div>

      {/* Tactile Glass Systems Grid (Adapts columns when Desktop Sidebar is open so titles stay spacious & readable!) */}
      <div
        className={`grid grid-cols-1 md:grid-cols-2 ${
          isDesktopSidebarOpen ? '2xl:grid-cols-3' : 'xl:grid-cols-3'
        } gap-3.5 sm:gap-4`}
      >
        {isLoadingCloud && systems.length === 0 && (
          <>
            {[0, 1, 2].map((idx) => (
              <div
                key={`cloud-skeleton-${idx}`}
                className="tzv-glass-card rounded-[22px] border border-slate-200/80 dark:border-slate-700/60 p-5 animate-pulse space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-slate-200 dark:bg-slate-800" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-32 rounded-lg bg-slate-200 dark:bg-slate-800" />
                    <div className="h-3 w-20 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
                  </div>
                </div>
                <div className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-800" />
                <div className="text-xs font-semibold text-slate-400">טוען מערכות…</div>
              </div>
            ))}
          </>
        )}

        {systems.map((sys) => {
          const sysIssues = issues.filter((i) => i.system === sys);
          const totalCount = sysIssues.length;
          const openCount = sysIssues.filter((i) => i.status !== 'נבדק תקין' && i.status !== 'חסום לבדיקה').length;
          const blockedCount = sysIssues.filter((i) => i.status === 'חסום לבדיקה').length;
          const criticalCount = sysIssues.filter(
            (i) => i.severity === 'קריטית' && i.status !== 'נבדק תקין' && i.status !== 'חסום לבדיקה'
          ).length;
          const resolvedCount = sysIssues.filter((i) => i.status === 'נבדק תקין').length;
          const unreadChatCount = chatUnreadBySystem[sys] || 0;
          const resolvedPercent =
            totalCount > 0 ? Math.round((resolvedCount / totalCount) * 100) : 0;

          return (
            <article
              key={sys}
              className="group tzw-card tzv-glass-card rounded-[22px] border border-slate-200/80 dark:border-slate-700/60 hover:border-blue-400/80 dark:hover:border-sky-400/70 p-4 sm:p-5 flex flex-col justify-between gap-4 transition-[border-color,box-shadow] duration-200"
            >
              {/* Top: Full-Width Readable System Title (up to 2 lines, never clipped after 3 chars!) + optional Manage button */}
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectSystem(sys)}
                    className="flex items-start gap-3 min-w-0 flex-1 text-right cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
                  >
                    <div className="w-10 h-10 rounded-2xl bg-blue-50 dark:bg-sky-500/15 border border-blue-200/70 dark:border-sky-400/25 flex items-center justify-center text-blue-600 dark:text-sky-400 group-hover:bg-blue-600 dark:group-hover:bg-sky-500 group-hover:text-white dark:group-hover:text-slate-950 transition-colors shrink-0 mt-0.5">
                      <Layers className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-1.5">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 mt-2 ${
                            criticalCount > 0
                              ? 'bg-rose-500'
                              : openCount > 0
                              ? 'bg-blue-600 dark:bg-sky-400'
                              : 'bg-emerald-500'
                          }`}
                          aria-hidden="true"
                        />
                        <h3 className="text-[15px] sm:text-base font-black text-slate-900 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-sky-300 transition-colors leading-snug line-clamp-2 break-words bidi-isolate">
                          {sys}
                        </h3>
                      </div>
                      <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                        {totalCount === 0 ? 'אין תקלות מדווחות' : `${totalCount} תקלות רשומות`}
                      </span>
                    </div>
                  </button>

                  {isAdmin && onManageSystem && (
                    <button
                      type="button"
                      onClick={() => onManageSystem(sys)}
                      className="p-2 rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                      title={`ניהול מערכת ${sys}`}
                      aria-label={`ניהול מערכת ${sys}`}
                    >
                      <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Clean 3-Metric Summary Strip */}
                <div className={`grid ${blockedCount > 0 ? 'grid-cols-4' : 'grid-cols-3'} gap-2 tabular-nums`}>
                  <div className="rounded-2xl bg-slate-100/75 dark:bg-slate-800/60 px-2.5 py-2 text-center">
                    <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      פתוחות
                    </span>
                    <span className="text-sm font-black font-mono text-amber-600 dark:text-amber-300">
                      {openCount}
                    </span>
                  </div>

                  <div className="rounded-2xl bg-slate-100/75 dark:bg-slate-800/60 px-2.5 py-2 text-center">
                    <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      קריטיות
                    </span>
                    <span
                      className={`text-sm font-black font-mono inline-flex items-center justify-center gap-0.5 ${
                        criticalCount > 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {criticalCount > 0 && (
                        <Flame className="w-3.5 h-3.5 fill-rose-500 text-rose-500" aria-hidden="true" />
                      )}
                      <span>{criticalCount}</span>
                    </span>
                  </div>

                  <div className="rounded-2xl bg-slate-100/75 dark:bg-slate-800/60 px-2.5 py-2 text-center">
                    <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      תקינות
                    </span>
                    <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400">
                      {resolvedCount}
                    </span>
                  </div>

                  {blockedCount > 0 && (
                    <div className="rounded-2xl bg-violet-50 dark:bg-violet-950/40 px-2.5 py-2 text-center">
                      <span className="block text-[11px] font-semibold text-violet-600 dark:text-violet-300">
                        חסומות
                      </span>
                      <span className="text-sm font-black font-mono text-violet-700 dark:text-violet-300">
                        {blockedCount}
                      </span>
                    </div>
                  )}
                </div>

                {/* Sleek Resolution Progress Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400 font-medium">
                      התקדמות בדיקות
                    </span>
                    <span className="font-extrabold font-mono text-blue-700 dark:text-sky-300">
                      {resolvedPercent}% תקין
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-blue-600 via-sky-500 to-emerald-500 transition-[width] duration-500"
                      style={{ width: `${resolvedPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Bottom CTA + Team Chat Pill */}
              <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectSystem(sys)}
                  className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700 dark:text-sky-300 hover:text-blue-800 dark:hover:text-sky-200 transition-colors cursor-pointer"
                >
                  <span>פתיחת לוח תקלות</span>
                  <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {onOpenSystemChat && (
                    <button
                      type="button"
                      onClick={() => onOpenSystemChat(sys)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                        unreadChatCount > 0
                          ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                          : 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-sky-500/15 dark:hover:text-sky-300'
                      }`}
                      title={`פתח צ׳אט צוות של מערכת ${sys}`}
                      aria-label={`צ׳אט מערכת ${sys}${unreadChatCount > 0 ? ` (${unreadChatCount} הודעות חדשות)` : ''}`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>צ׳אט</span>
                      {unreadChatCount > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white font-mono text-[10px] tabular-nums">
                          {unreadChatCount > 99 ? '99+' : unreadChatCount}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}

        {isAdmin && (
          <button
            type="button"
            onClick={handleAddNewSystemClick}
            className="group min-h-[210px] rounded-[22px] border-2 border-dashed border-slate-300/90 dark:border-slate-700/80 hover:border-blue-500 dark:hover:border-sky-400 bg-white/50 dark:bg-slate-900/45 hover:bg-blue-50/60 dark:hover:bg-sky-950/30 backdrop-blur-sm p-6 flex flex-col items-center justify-center text-center gap-3 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-800/90 group-hover:bg-blue-600 dark:group-hover:bg-sky-500 border border-slate-200/90 dark:border-slate-700 group-hover:border-transparent text-blue-600 dark:text-sky-400 group-hover:text-white dark:group-hover:text-slate-950 shadow-xs flex items-center justify-center transition-all group-hover:scale-105">
              <Plus className="w-6 h-6 stroke-[2.5]" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <div className="text-sm sm:text-[15px] font-black text-slate-800 dark:text-slate-100 group-hover:text-blue-700 dark:group-hover:text-sky-300 transition-colors">
                הוספת מערכת חדשה
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                הגדרת סביבת בדיקות ייעודית נוספת
              </div>
            </div>
          </button>
        )}

        {!isLoadingCloud && systems.length === 0 && (
          <div className="col-span-full tzv-glass-card rounded-[22px] border border-slate-200/80 dark:border-slate-700/60 p-8 text-center space-y-2">
            <div className="text-sm font-black text-slate-800 dark:text-slate-100">
              עדיין אין מערכות מוגדרות עבור החשבון שלך
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              פנה למנהל המערכת לשיוך פרויקטים או הוסף מערכת חדשה.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
