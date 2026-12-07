import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Columns3,
  Home,
  Layers,
  LayoutGrid,
  MessageCircle,
  Plus,
  Table2,
  X
} from 'lucide-react';
import { useMobileBackHandler } from '../utils/modalViewportAndBack';

interface MobileBottomNavProps {
  viewMode: 'cards' | 'table' | 'kanban';
  onViewModeChange: (mode: 'cards' | 'table' | 'kanban') => void;
  systems: string[];
  activeSystem: string;
  onSelectSystem: (sys: string) => void;
  canCreateOrEdit: boolean;
  onOpenNewIssue: () => void;
  totalUnreadChatCount: number;
  activeSystemUnreadChatCount: number;
  unreadChatBySystem: Record<string, number>;
  onOpenChat: () => void;
  onOpenSystemChat: (sys: string) => void;
  isSidebarOpen: boolean;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  viewMode,
  onViewModeChange,
  systems,
  activeSystem,
  onSelectSystem,
  canCreateOrEdit,
  onOpenNewIssue,
  totalUnreadChatCount,
  activeSystemUnreadChatCount,
  unreadChatBySystem,
  onOpenChat,
  onOpenSystemChat,
  isSidebarOpen
}) => {
  const [sheetMode, setSheetMode] = useState<'none' | 'systems' | 'chatPick' | 'view'>('none');
  const sheetRef = useRef<HTMLDivElement>(null);

  const isSheetOpen = sheetMode !== 'none';
  const isHome = !activeSystem || activeSystem === 'HOME';
  const chatBadge = isHome ? totalUnreadChatCount : activeSystemUnreadChatCount;

  useMobileBackHandler(isSheetOpen, () => setSheetMode('none'));

  useEffect(() => {
    if (isSidebarOpen && isSheetOpen) {
      setSheetMode('none');
    }
  }, [isSidebarOpen, isSheetOpen]);

  useEffect(() => {
    if (!isSheetOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (sheetRef.current && !sheetRef.current.contains(e.target as Node)) {
        setSheetMode('none');
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetMode('none');
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isSheetOpen]);

  const handleChatDockClick = () => {
    if (!isHome) {
      setSheetMode('none');
      onOpenChat();
      return;
    }
    if (systems.length === 1) {
      setSheetMode('none');
      onOpenSystemChat(systems[0]);
      return;
    }
    setSheetMode((prev) => (prev === 'chatPick' ? 'none' : 'chatPick'));
  };

  return (
    <>
      {/* Concept C Bottom Sheet: Quick Systems / Chat Picker / View Mode */}
      {isSheetOpen && (
        <div
          ref={sheetRef}
          dir="rtl"
          role="dialog"
          aria-modal="false"
          aria-label={
            sheetMode === 'chatPick'
              ? 'בחר צ׳אט מערכתי'
              : sheetMode === 'view'
              ? 'בחר סגנון תצוגה'
              : 'בחר מערכת פעילה'
          }
          className="md:hidden fixed bottom-[5.25rem] right-3 left-3 z-30 tzv-glass-card border border-slate-200/90 dark:border-slate-700/80 rounded-3xl shadow-2xl p-3.5 max-h-[60dvh] overflow-y-auto modal-scroll-area animate-in fade-in"
        >
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600 mx-auto mb-3" />
          <div className="flex items-center justify-between pb-2.5 mb-2 border-b border-slate-200/70 dark:border-slate-800">
            <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
              {sheetMode === 'chatPick' ? (
                <>
                  <MessageCircle className="w-4 h-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                  <span>בחר צ׳אט של מערכת</span>
                </>
              ) : sheetMode === 'view' ? (
                <>
                  <LayoutGrid className="w-4 h-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                  <span>בחר סגנון תצוגה</span>
                </>
              ) : (
                <>
                  <Layers className="w-4 h-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />
                  <span>מעבר מהיר בין מערכות</span>
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => setSheetMode('none')}
              aria-label="סגור"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {sheetMode === 'view' ? (
            <div className="grid grid-cols-1 gap-1.5">
              {(
                [
                  { id: 'table', label: 'טבלה חכמה', Icon: Table2 },
                  { id: 'cards', label: 'כרטיסיות חכמות', Icon: LayoutGrid },
                  { id: 'kanban', label: 'לוח קנבן', Icon: Columns3 }
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = viewMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      onViewModeChange(id);
                      setSheetMode('none');
                    }}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-2xl text-xs font-bold transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-600 dark:bg-sky-500 text-white dark:text-slate-950'
                        : 'bg-slate-100/75 dark:bg-slate-800/75 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      <span>{label}</span>
                    </span>
                    {active && <Check className="w-4 h-4" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-1.5">
              {sheetMode === 'systems' && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectSystem('HOME');
                    setSheetMode('none');
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-2xl text-xs font-bold transition-colors cursor-pointer ${
                    isHome
                      ? 'bg-blue-600 dark:bg-sky-500 text-white dark:text-slate-950'
                      : 'bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Home className="w-4 h-4" aria-hidden="true" />
                    <span>דף הבית — כל המערכות</span>
                  </span>
                  {isHome && <Check className="w-4 h-4" aria-hidden="true" />}
                </button>
              )}

              {systems.map((sys) => {
                const isSelected = activeSystem === sys;
                const unread = unreadChatBySystem[sys] || 0;
                return (
                  <button
                    key={sys}
                    type="button"
                    onClick={() => {
                      if (sheetMode === 'chatPick') {
                        onOpenSystemChat(sys);
                      } else {
                        onSelectSystem(sys);
                      }
                      setSheetMode('none');
                    }}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl text-xs font-bold transition-colors cursor-pointer text-right ${
                      sheetMode === 'systems' && isSelected
                        ? 'bg-blue-600 dark:bg-sky-500 text-white dark:text-slate-950'
                        : 'bg-slate-100/70 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/80'
                    }`}
                  >
                    <span className="truncate bidi-isolate">{sys}</span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {unread > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-mono font-bold tabular-nums">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      )}
                      {sheetMode === 'systems' && isSelected && (
                        <Check className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Concept C Floating Pill Dock + Separate Circular '+' FAB (z-30 strictly below z-50 modals!) */}
      <div
        dir="rtl"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 pointer-events-none px-3 pb-2.5 pt-1 safe-bottom"
      >
        <div className="max-w-md mx-auto flex items-center gap-2.5">
          <nav
            aria-label="סרגל ניווט תחתון"
            className="pointer-events-auto flex-1 h-14 px-1.5 rounded-full tzv-glass-card border border-slate-200/90 dark:border-slate-700/80 shadow-[0_14px_34px_rgba(15,35,75,0.18)] dark:shadow-[0_18px_40px_rgba(0,0,0,0.58)] flex items-center justify-around"
          >
            {/* 1. Home */}
            <button
              type="button"
              onClick={() => {
                setSheetMode('none');
                onSelectSystem('HOME');
                if (typeof window !== 'undefined') {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              className={`flex flex-col items-center justify-center min-w-[58px] h-11 px-3 rounded-full transition-colors cursor-pointer ${
                isHome && !isSheetOpen
                  ? 'bg-blue-600/12 dark:bg-sky-400/18 text-blue-700 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-sky-300'
              }`}
              aria-label="דף הבית"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              <span className="text-[10px] font-extrabold mt-0.5">בית</span>
            </button>

            {/* 2. Systems Switcher */}
            <button
              type="button"
              onClick={() =>
                setSheetMode((prev) => (prev === 'systems' ? 'none' : 'systems'))
              }
              className={`flex flex-col items-center justify-center min-w-[58px] h-11 px-3 rounded-full transition-colors cursor-pointer ${
                sheetMode === 'systems' || (!isHome && !isSheetOpen)
                  ? 'bg-blue-600/12 dark:bg-sky-400/18 text-blue-700 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-sky-300'
              }`}
              aria-label="מערכות"
              aria-expanded={sheetMode === 'systems'}
            >
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span className="text-[10px] font-extrabold mt-0.5">מערכות</span>
            </button>

            {/* 3. Team Chat */}
            <button
              type="button"
              onClick={handleChatDockClick}
              className={`relative flex flex-col items-center justify-center min-w-[58px] h-11 px-3 rounded-full transition-colors cursor-pointer ${
                sheetMode === 'chatPick'
                  ? 'bg-blue-600/12 dark:bg-sky-400/18 text-blue-700 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-sky-300'
              }`}
              aria-label="צ׳אט צוות"
            >
              <span className="relative">
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                {chatBadge > 0 && (
                  <span className="absolute -top-1.5 -left-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black flex items-center justify-center tabular-nums">
                    {chatBadge > 99 ? '99+' : chatBadge}
                  </span>
                )}
              </span>
              <span className="text-[10px] font-extrabold mt-0.5">צ׳אט</span>
            </button>

            {/* 4. View Switcher (Only when inside a system — zero duplication with top Header!) */}
            {!isHome && (
              <button
                type="button"
                onClick={() =>
                  setSheetMode((prev) => (prev === 'view' ? 'none' : 'view'))
                }
                className={`flex flex-col items-center justify-center min-w-[58px] h-11 px-3 rounded-full transition-colors cursor-pointer ${
                  sheetMode === 'view'
                    ? 'bg-blue-600/12 dark:bg-sky-400/18 text-blue-700 dark:text-sky-300'
                    : 'text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-sky-300'
                }`}
                aria-label="החלף תצוגה"
                aria-expanded={sheetMode === 'view'}
              >
                {viewMode === 'table' && <Table2 className="w-4 h-4" aria-hidden="true" />}
                {viewMode === 'cards' && <LayoutGrid className="w-4 h-4" aria-hidden="true" />}
                {viewMode === 'kanban' && <Columns3 className="w-4 h-4" aria-hidden="true" />}
                <span className="text-[10px] font-extrabold mt-0.5">תצוגה</span>
              </button>
            )}
          </nav>

          {/* Separate Tactile '+' Floating Action Button (QA & Admin only) */}
          {canCreateOrEdit && (
            <button
              type="button"
              onClick={() => {
                setSheetMode('none');
                onOpenNewIssue();
              }}
              aria-label="דווח תקלה חדשה"
              title="דווח תקלה חדשה"
              className="pointer-events-auto w-14 h-14 rounded-full bg-gradient-to-tr from-[#1D4ED8] via-[#2563EB] to-[#0284C7] dark:from-[#0284C7] dark:to-[#38BDF8] text-white dark:text-slate-950 shadow-[0_10px_26px_rgba(29,78,216,0.42)] flex items-center justify-center active:scale-95 transition-transform cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Plus className="w-6 h-6 stroke-[2.6]" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </>
  );
};
