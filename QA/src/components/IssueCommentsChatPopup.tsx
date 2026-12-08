import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  FileText,
  History,
  ImagePlus,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Send,
  X
} from 'lucide-react';
import { STATUS_CONFIG, StdIssue } from '../types/std';
import { TeamMember } from '../utils/teamMembers';
import { formatHebrewDateTime } from './IssueCard';
import { MediaThumbnail } from './MediaThumbnail';
import {
  extractImagesFromClipboardEvent,
  processScreenshotFile
} from '../utils/imageUtils';
import { sanitizeImageUrl } from '../utils/securityUtils';
import { getRoleBadgeStyle, getRoleDisplayLabel } from '../utils/roleUtils';
import { useModalUx } from '../utils/modalViewportAndBack';
import {
  buildIssueTimelineEntries,
  isCommentFromCurrentUser,
  resolveCommentAuthorMeta
} from '../utils/issueCommentsUtils';

interface IssueCommentsChatPopupProps {
  issue: StdIssue;
  currentUserName: string;
  teamMembers?: TeamMember[];
  onAddComment: (issueId: string, text: string, screenshot?: string) => void;
  onOpenLightbox: (images: string[], index: number, title: string) => void;
  onClose: () => void;
}

type PopupTab = 'comments' | 'history';

function formatBubbleTime(ts: number): string {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    const now = new Date();
    const isToday =
      d.getDate() === now.getDate() &&
      d.getMonth() === now.getMonth() &&
      d.getFullYear() === now.getFullYear();
    if (isToday) {
      return d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
    }
    return formatHebrewDateTime(ts);
  } catch {
    return formatHebrewDateTime(ts);
  }
}

export const IssueCommentsChatPopup: React.FC<IssueCommentsChatPopupProps> = ({
  issue,
  currentUserName,
  teamMembers = [],
  onAddComment,
  onOpenLightbox,
  onClose
}) => {
  const [activeTab, setActiveTab] = useState<PopupTab>('comments');
  const [showDescription, setShowDescription] = useState<boolean>(false);
  const [draftText, setDraftText] = useState<string>('');
  const [attachment, setAttachment] = useState<string | undefined>(undefined);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [viewportBox, setViewportBox] = useState<{
    top: number;
    height: number;
    isKeyboardOpen: boolean;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevIssueIdRef = useRef<string>(issue.id);

  // Lock background scroll ONLY on mobile (< sm) so desktop users can freely scroll & click other table rows;
  // Back button / swipe-back closes the popup cleanly on both viewports.
  useModalUx(true, onClose, { lockScroll: isMobileViewport });

  // Track mobile breakpoint + visualViewport height above soft keyboard (iOS Safari / Android Chrome)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncViewport = () => {
      const mobile = window.innerWidth < 640;
      setIsMobileViewport(mobile);

      if (!mobile) {
        setViewportBox(null);
        return;
      }

      const vv = window.visualViewport;
      if (!vv) {
        setViewportBox(null);
        return;
      }
      const layoutHeight = window.innerHeight || document.documentElement.clientHeight || vv.height;
      const isKeyboardOpen = layoutHeight - vv.height > 110;
      setViewportBox({
        top: Math.max(0, Math.round(vv.offsetTop)),
        height: Math.max(260, Math.round(vv.height)),
        isKeyboardOpen
      });
    };

    syncViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, []);

  // Close on Escape (deferring if Lightbox is currently open above this popup)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[data-tzv-lightbox="open"]')) return;
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Reset transient UI state cleanly when user switches directly to another issue from the table
  useEffect(() => {
    if (prevIssueIdRef.current !== issue.id) {
      prevIssueIdRef.current = issue.id;
      setActiveTab('comments');
      setShowDescription(false);
      setDraftText('');
      setAttachment(undefined);
    }
  }, [issue.id]);

  // Auto-focus composer on desktop when opening or switching issues in comments tab
  useEffect(() => {
    if (activeTab !== 'comments' || isMobileViewport) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(timer);
  }, [issue.id, activeTab, isMobileViewport]);

  // Smooth auto-scroll to latest comment on open, issue switch, tab switch, or new comment
  useEffect(() => {
    if (activeTab !== 'comments') return;
    const raf = window.requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [issue.id, issue.comments.length, activeTab]);

  // Auto-grow textarea height smoothly up to ~4 lines
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  }, [draftText]);

  const timelineEntries = useMemo(() => buildIssueTimelineEntries(issue), [issue]);
  const statusStyle = STATUS_CONFIG[issue.status] || STATUS_CONFIG['פתוח'];
  const canSend = Boolean(draftText.trim() || attachment);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canSend) return;
    const textToSend = draftText.trim() || 'צורף צילום מסך להערה';
    onAddComment(issue.id, textToSend, attachment);
    setDraftText('');
    setAttachment(undefined);
    window.setTimeout(() => {
      inputRef.current?.focus();
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, 30);
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const pasted = await extractImagesFromClipboardEvent(e);
    if (pasted.length > 0) {
      e.preventDefault();
      setAttachment(pasted[0]);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const processed = await processScreenshotFile(file);
    setAttachment(processed);
    e.target.value = '';
    inputRef.current?.focus();
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const mobileOverlayStyle: React.CSSProperties | undefined =
    isMobileViewport && viewportBox
      ? { top: `${viewportBox.top}px`, height: `${viewportBox.height}px` }
      : isMobileViewport
      ? { top: 0, bottom: 0 }
      : undefined;

  return (
    <>
      {/* Mobile-only Backdrop (Desktop stays backdrop-free so the table behind remains interactive!) */}
      <div
        onClick={onClose}
        className="sm:hidden fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] overscroll-none animate-in fade-in duration-150"
        aria-hidden="true"
      />

      {/* Mobile Viewport Wrapper (< sm) / Desktop Floating Bottom-Left Card (sm+) */}
      <div
        className={
          isMobileViewport
            ? 'fixed inset-x-0 z-50 flex items-end justify-center pointer-events-none overflow-hidden overscroll-none'
            : 'fixed bottom-4 left-4 z-50 pointer-events-none'
        }
        style={mobileOverlayStyle}
        dir="rtl"
      >
        <section
          role="dialog"
          aria-modal={isMobileViewport}
          aria-label={`הערות לתקלה #${issue.testCaseId}`}
          className={`pointer-events-auto flex flex-col overflow-hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-700/80 shadow-[0_24px_60px_-14px_rgba(15,23,42,0.28)] dark:shadow-[0_26px_64px_-12px_rgba(0,0,0,0.72)] animate-in fade-in duration-150 ${
            isMobileViewport
              ? viewportBox?.isKeyboardOpen
                ? 'w-full h-full rounded-none'
                : 'w-full h-[88%] max-h-[92%] rounded-t-3xl slide-in-from-bottom-4'
              : 'w-[min(92vw,410px)] h-[min(78vh,540px)] rounded-3xl zoom-in-95'
          }`}
        >
          {/* Mobile Drag Pill Indicator (hidden when keyboard is open to maximize vertical space) */}
          {isMobileViewport && !viewportBox?.isKeyboardOpen && (
            <div className="flex justify-center pt-2 pb-0.5 bg-white/95 dark:bg-slate-900/95 shrink-0">
              <span className="w-10 h-1 rounded-full bg-slate-300/90 dark:bg-slate-700" />
            </div>
          )}

          {/* Compact Modern Header */}
          <div className="shrink-0 px-3.5 sm:px-4 pt-3 pb-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-gradient-to-l from-slate-50/95 via-white/95 to-blue-50/45 dark:from-slate-950/90 dark:via-slate-900/95 dark:to-indigo-950/35 space-y-2">
            {/* Row 1: #ID + Subject + Status Badge + Close X */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 border border-blue-200/80 dark:border-sky-500/30 font-mono text-[11px] font-extrabold tabular-nums shrink-0">
                    #{issue.testCaseId}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-extrabold leading-none shrink-0 ${statusStyle.bgBadge} ${statusStyle.textBadge} ${statusStyle.borderBadge}`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dotColor}`} />
                    <span>{issue.status}</span>
                  </span>
                </div>
                <h3
                  className="text-xs sm:text-[13px] font-black text-slate-900 dark:text-white truncate rtl-safe leading-snug"
                  title={issue.subject}
                >
                  {issue.subject}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white border border-slate-200/70 dark:border-slate-700/70 transition cursor-pointer shrink-0"
                aria-label="סגור חלונית הערות"
                title="סגור (Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Row 2: Compact Tabs ("הערות" | "היסטוריה") + Collapsible Description Toggle */}
            <div className="flex items-center justify-between gap-2">
              <div
                className="inline-flex items-center p-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/70"
                role="tablist"
                aria-label="לשוניות חלונית תקלה"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'comments'}
                  onClick={() => setActiveTab('comments')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold transition cursor-pointer tabular-nums ${
                    activeTab === 'comments'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <MessageSquare className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>הערות ({issue.comments.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'history'}
                  onClick={() => setActiveTab('history')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold transition cursor-pointer tabular-nums ${
                    activeTab === 'history'
                      ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <History className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>היסטוריה ({timelineEntries.length})</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowDescription((prev) => !prev)}
                aria-expanded={showDescription}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer shrink-0 ${
                  showDescription
                    ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-sky-300 border-blue-200/80 dark:border-sky-500/30'
                    : 'bg-white/80 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 border-slate-200/80 dark:border-slate-700/70'
                }`}
                title="הצג או הסתר את תיאור התקלה"
              >
                <FileText className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{showDescription ? 'הסתר פירוט' : 'הצג פירוט תקלה'}</span>
                <ChevronDown
                  className={`w-3 h-3 shrink-0 transition-transform duration-150 ${
                    showDescription ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {/* Collapsible Issue Description Peek (Closed by Default) */}
            {showDescription && (
              <div className="p-2.5 rounded-2xl bg-slate-50/95 dark:bg-slate-950/80 border border-slate-200/85 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words rtl-safe max-h-28 overflow-y-auto modal-scroll-area animate-in fade-in duration-100">
                {issue.description?.trim() || 'אין פירוט נוסף לתקלה זו.'}
              </div>
            )}
          </div>

          {/* Body: Comments Chat Bubbles OR Issue History Timeline */}
          {activeTab === 'comments' ? (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto modal-scroll-area px-3.5 py-3.5 space-y-3 bg-slate-50/85 dark:bg-slate-950/65">
                {issue.comments.length === 0 ? (
                  <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-5 py-6">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-sky-500/30 flex items-center justify-center text-blue-600 dark:text-sky-400 mb-3">
                      <MessageCircle className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <p className="text-xs sm:text-[13px] font-bold text-slate-700 dark:text-slate-200 leading-relaxed">
                      אין עדיין הערות לתקלה זו — התחל שיחה למטה
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                      ניתן גם להדביק צילום מסך ישירות ב-Ctrl+V
                    </p>
                  </div>
                ) : (
                  issue.comments.map((c) => {
                    const isMine = isCommentFromCurrentUser(c.author, currentUserName);
                    const authorMeta = resolveCommentAuthorMeta(c.author, {
                      commentRole: c.role,
                      commentIsTeamLead: c.isTeamLead,
                      teamMembers
                    });
                    const roleLabel = getRoleDisplayLabel(authorMeta.role, authorMeta.isTeamLead);
                    const roleStyle = getRoleBadgeStyle(authorMeta.role, authorMeta.isTeamLead);
                    const safeShot = c.screenshot ? sanitizeImageUrl(c.screenshot) : null;

                    if (isMine) {
                      return (
                        <div key={c.id} className="flex flex-col items-start">
                          <div className="max-w-[85%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-600/15 space-y-1.5">
                            {c.text && (
                              <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words rtl-safe">
                                {c.text}
                              </p>
                            )}
                            {safeShot && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenLightbox(
                                    [c.screenshot!],
                                    0,
                                    `תמונה בהערה #${issue.testCaseId} (${authorMeta.displayName})`
                                  )
                                }
                                className="group/shot relative block rounded-xl overflow-hidden border border-white/20 bg-slate-950/60 w-44 h-28 cursor-zoom-in"
                                title="לחץ להגדלה וזום"
                              >
                                <MediaThumbnail
                                  src={c.screenshot!}
                                  alt="צילום מסך בהערה"
                                  objectFit="cover"
                                  compact
                                  className="w-full h-full"
                                />
                                <span className="absolute inset-0 bg-black/0 group-hover/shot:bg-black/30 flex items-center justify-center opacity-0 group-hover/shot:opacity-100 transition-opacity">
                                  <Maximize2 className="w-4 h-4 text-white drop-shadow" />
                                </span>
                              </button>
                            )}
                            <div className="flex items-center justify-end gap-1.5 text-[10px] font-mono text-blue-100/85 tabular-nums pt-0.5">
                              <span>{formatBubbleTime(c.createdAt)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div key={c.id} className="flex items-end justify-end gap-2">
                        <div className="max-w-[82%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200/85 dark:border-slate-800 shadow-[0_1px_3px_rgba(15,23,42,0.05)] space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              <span className="text-[11px] font-extrabold text-slate-900 dark:text-white truncate rtl-safe">
                                {authorMeta.displayName}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-bold border leading-none ${roleStyle.badge}`}
                              >
                                {roleLabel}
                              </span>
                            </div>
                          </div>

                          {c.text && (
                            <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words rtl-safe">
                              {c.text}
                            </p>
                          )}

                          {safeShot && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenLightbox(
                                  [c.screenshot!],
                                  0,
                                  `תמונה בהערה #${issue.testCaseId} (${authorMeta.displayName})`
                                )
                              }
                              className="group/shot relative block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950 w-44 h-28 cursor-zoom-in"
                              title="לחץ להגדלה וזום"
                            >
                              <MediaThumbnail
                                src={c.screenshot!}
                                alt="צילום מסך בהערה"
                                objectFit="cover"
                                compact
                                className="w-full h-full"
                              />
                              <span className="absolute inset-0 bg-black/0 group-hover/shot:bg-black/30 flex items-center justify-center opacity-0 group-hover/shot:opacity-100 transition-opacity">
                                <Maximize2 className="w-4 h-4 text-white drop-shadow" />
                              </span>
                            </button>
                          )}

                          <div className="flex items-center justify-end text-[10px] font-mono text-slate-400 dark:text-slate-500 tabular-nums pt-0.5">
                            <span>{formatBubbleTime(c.createdAt)}</span>
                          </div>
                        </div>

                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 border border-black/5 dark:border-white/10 ${roleStyle.avatarBg}`}
                          title={`${authorMeta.displayName} (${roleLabel})`}
                          aria-hidden="true"
                        >
                          {authorMeta.initials}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Modern Bottom Composer */}
              <div
                className={`shrink-0 px-3 py-2.5 border-t border-slate-200/85 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 space-y-2 ${
                  isMobileViewport && !viewportBox?.isKeyboardOpen ? 'safe-bottom' : ''
                }`}
              >
                {attachment && (
                  <div className="inline-flex items-center gap-2 px-2 py-1.5 rounded-2xl bg-blue-50/90 dark:bg-blue-950/60 border border-blue-200/80 dark:border-blue-800/80 animate-in fade-in duration-100">
                    <img
                      src={attachment}
                      alt="תצוגה מקדימה לתמונה מצורפת"
                      className="w-10 h-10 rounded-xl object-cover bg-slate-900 border border-black/10 shrink-0"
                    />
                    <span className="text-[11px] font-bold text-blue-800 dark:text-sky-300">
                      תמונה מוכנה לשליחה
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachment(undefined)}
                      className="w-6 h-6 rounded-full flex items-center justify-center text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition cursor-pointer"
                      aria-label="הסר תמונה מצורפת"
                      title="הסר תמונה"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="flex items-end gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileUpload}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-9 h-9 rounded-full flex items-center justify-center bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/15 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-sky-400 border border-slate-200/80 dark:border-slate-700/80 transition cursor-pointer shrink-0"
                    title="צרף צילום מסך (או הדבק ב-Ctrl+V)"
                    aria-label="צרף צילום מסך להערה"
                  >
                    <ImagePlus className="w-4 h-4" />
                  </button>

                  <textarea
                    ref={inputRef}
                    rows={1}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    onPaste={handlePaste}
                    onKeyDown={handleComposerKeyDown}
                    placeholder={`כתוב הערה כ-${currentUserName}...`}
                    aria-label="תוכן ההערה"
                    className="flex-1 min-h-[38px] max-h-24 resize-none px-3.5 py-2 rounded-2xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/90 dark:bg-slate-950/75 text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 dark:focus:border-sky-500 transition rtl-safe leading-snug"
                  />

                  <button
                    type="submit"
                    disabled={!canSend}
                    className="w-9 h-9 rounded-full flex items-center justify-center bg-gradient-to-br from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-40 disabled:pointer-events-none text-white shadow-sm shadow-blue-600/20 transition cursor-pointer shrink-0"
                    aria-label="שלח הערה"
                    title="שלח (Enter)"
                  >
                    <Send className="w-4 h-4 rotate-180" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            /* History Tab: Clean Per-Issue Timeline */
            <div className="flex-1 min-h-0 overflow-y-auto modal-scroll-area p-4 bg-slate-50/85 dark:bg-slate-950/65">
              {timelineEntries.length === 0 ? (
                <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center text-xs text-slate-400 dark:text-slate-500">
                  <History className="w-7 h-7 mb-2 opacity-60" />
                  <span>אין עדיין היסטוריה מתועדת לתקלה זו</span>
                </div>
              ) : (
                <ol className="relative space-y-3 pr-4 before:content-[''] before:absolute before:top-2 before:bottom-2 before:right-1.5 before:w-px before:bg-slate-200 dark:before:bg-slate-800">
                  {timelineEntries.map((entry) => {
                    const actorMeta = resolveCommentAuthorMeta(entry.actor, { teamMembers });
                    const roleLabel = getRoleDisplayLabel(actorMeta.role, actorMeta.isTeamLead);
                    const roleStyle = getRoleBadgeStyle(actorMeta.role, actorMeta.isTeamLead);

                    return (
                      <li key={entry.id} className="relative">
                        <span
                          className={`absolute -right-[17px] top-2.5 w-2.5 h-2.5 rounded-full ring-4 ring-slate-50 dark:ring-slate-950 ${
                            entry.isCreation
                              ? 'bg-emerald-500'
                              : entry.action.includes('סטטוס')
                              ? 'bg-blue-500'
                              : 'bg-amber-500'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/85 dark:border-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-1">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              <span className="text-[11px] font-extrabold text-slate-900 dark:text-slate-100 truncate rtl-safe">
                                {actorMeta.displayName}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-bold border leading-none ${roleStyle.badge}`}
                              >
                                {roleLabel}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                              {formatHebrewDateTime(entry.timestamp)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed rtl-safe">
                            {entry.action}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}
        </section>
      </div>
    </>
  );
};
