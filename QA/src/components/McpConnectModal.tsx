import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Bot,
  Download,
  Copy,
  Check,
  Eye,
  EyeOff,
  ShieldCheck,
  Terminal,
  Sparkles,
  AlertTriangle,
  KeyRound,
  Lock,
  HelpCircle,
  ChevronDown,
  CheckCircle2,
  FolderOpen,
  BookOpen,
  Zap,
  ArrowLeft
} from 'lucide-react';
import { TeamRole } from '../types/std';
import { syncService } from '../services/syncService';
import {
  buildClaudeCodeAddCommand,
  buildMcpServerConfigJson,
  buildMcpServerEntrySnippet,
  getMcpScriptDownloadUrl,
  maskMcpTokenForDisplay
} from '../utils/mcpTokenUtils';
import { useModalUx } from '../utils/modalViewportAndBack';
import { getRoleDisplayLabel } from '../utils/roleUtils';

interface McpConnectModalProps {
  currentUserName: string;
  currentUserRole: TeamRole;
  isTeamLead?: boolean;
  isAdmin: boolean;
  allowedSystems?: string[];
  onOpenAdminMcpSetup?: () => void;
  onClose: () => void;
}

type MainTab = 'quick' | 'guide';
type ClientKind = 'antigravity' | 'claude-code' | 'claude-desktop';
type GuideSection = 'steps' | 'prompts' | 'faq' | null;

const SAVED_SCRIPT_PATH_KEY = 'tzavman_mcp_script_path_v1';
const DEFAULT_SCRIPT_PATH_PLACEHOLDER = 'C:/Users/YOUR_USER/Downloads/tzavman-mcp.mjs';

export const McpConnectModal: React.FC<McpConnectModalProps> = ({
  currentUserName,
  currentUserRole,
  isTeamLead = false,
  isAdmin,
  allowedSystems,
  onOpenAdminMcpSetup,
  onClose
}) => {
  const [mainTab, setMainTab] = useState<MainTab>('quick');
  const [activeClient, setActiveClient] = useState<ClientKind>('antigravity');
  const [openGuideSection, setOpenGuideSection] = useState<GuideSection>('steps');
  const [scriptPath, setScriptPath] = useState<string>(() => {
    try {
      return localStorage.getItem(SAVED_SCRIPT_PATH_KEY) || DEFAULT_SCRIPT_PATH_PLACEHOLDER;
    } catch {
      return DEFAULT_SCRIPT_PATH_PLACEHOLDER;
    }
  });
  const [revealToken, setRevealToken] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mcpStatus, setMcpStatus] = useState(() => syncService.getMcpBridgeStatus());

  useEffect(() => {
    return syncService.subscribeMcpBridgeStatus((status) => {
      setMcpStatus(status);
    });
  }, []);

  const tokenResult = useMemo(
    () => syncService.generatePersonalMcpToken(),
    [mcpStatus.enabled, mcpStatus.configured]
  );
  const personalToken = tokenResult.ok && tokenResult.token ? tokenResult.token : '';
  const displayToken = revealToken ? personalToken : maskMcpTokenForDisplay(personalToken);

  const isUsingPlaceholderPath =
    !scriptPath.trim() ||
    scriptPath.includes('YOUR_USER') ||
    scriptPath.includes('YourName');

  const jsonConfigReal = useMemo(
    () => (personalToken ? buildMcpServerConfigJson(scriptPath, personalToken) : ''),
    [scriptPath, personalToken]
  );
  const jsonConfigDisplay = useMemo(
    () => (personalToken ? buildMcpServerConfigJson(scriptPath, displayToken) : ''),
    [scriptPath, personalToken, displayToken]
  );
  const entrySnippetReal = useMemo(
    () => (personalToken ? buildMcpServerEntrySnippet(scriptPath, personalToken) : ''),
    [scriptPath, personalToken]
  );

  const claudeCliReal = useMemo(
    () => (personalToken ? buildClaudeCodeAddCommand(scriptPath, personalToken) : ''),
    [scriptPath, personalToken]
  );
  const claudeCliDisplay = useMemo(
    () => (personalToken ? buildClaudeCodeAddCommand(scriptPath, displayToken) : ''),
    [scriptPath, personalToken, displayToken]
  );

  const handleScriptPathChange = (val: string) => {
    setScriptPath(val);
    try {
      localStorage.setItem(SAVED_SCRIPT_PATH_KEY, val);
    } catch {
      // ignore storage errors
    }
  };

  const handleCopy = async (id: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2200);
    } catch {
      // ignore clipboard error
    }
  };

  const handleDownloadScript = () => {
    const url = getMcpScriptDownloadUrl();
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tzavman-mcp.mjs';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const roleLabel = getRoleDisplayLabel(currentUserRole, isTeamLead, isAdmin);
  const canCreateIssues = isAdmin || currentUserRole === 'qa';
  const primaryExampleSystem =
    allowedSystems && allowedSystems.length > 0 ? allowedSystems[0] : 'CARGO';
  const systemsSummary =
    isAdmin || !allowedSystems || allowedSystems.length === 0
      ? 'כל המערכות הפעילות'
      : allowedSystems.join(', ');

  const isJsonClient = activeClient !== 'claude-code';
  const primaryCopyText = isJsonClient ? jsonConfigReal : claudeCliReal;
  const primaryDisplayCode = isJsonClient ? jsonConfigDisplay : claudeCliDisplay;
  const primaryCopyLabel =
    activeClient === 'claude-code'
      ? 'העתק פקודת CLI'
      : activeClient === 'claude-desktop'
      ? 'העתק JSON ל-Claude Desktop'
      : 'העתק JSON ל-Antigravity';

  const configFileNameHint =
    activeClient === 'claude-code'
      ? 'הדבקה ישירה בטרמינל (PowerShell / Terminal)'
      : activeClient === 'claude-desktop'
      ? 'claude_desktop_config.json'
      : 'mcp_config.json';

  const firstTestPrompt =
    'תבדוק ב-tzavman מי אני, אילו מערכות פתוחות עבורי וכמה תקלות פתוחות יש בכל אחת';

  const rolePrompts = canCreateIssues
    ? [
        {
          id: 'p-create',
          title: 'פתיחת תקלה חדשה + צילום מסך',
          text: `תבדוק קודם ב-tzavman אם כבר קיימת תקלה דומה במערכת ${primaryExampleSystem}, ואם לא — תפתח תקלה חדשה על [תאר את הבעיה] בחומרה גבוהה ותצרף את צילום המסך מהנתיב [נתיב התמונה].`
        },
        {
          id: 'p-batch',
          title: 'פתיחת כמה תקלות ברצף מדוח בדיקות',
          text: `הנה רשימת הבאגים שמצאתי עכשיו ב-${primaryExampleSystem}. תעבור עליהם אחד-אחד ותפתח לכל אחד תקלה מסודרת ב-tzavman עם כותרת ברורה, פירוט ושלבי שחזור.`
        },
        {
          id: 'p-close',
          title: 'אישור תיקון וסגירת תסריט',
          text: `תעביר את תסריט #5 במערכת ${primaryExampleSystem} ב-tzavman לסטטוס "נבדק תקין" ותוסיף הערה שהבדיקה החוזרת עברה בהצלחה.`
        }
      ]
    : [
        {
          id: 'p-list',
          title: 'רשימת תקלות פתוחות לטיפול',
          text: `תציג לי מ-tzavman את כל התקלות הפתוחות והקריטיות במערכת ${primaryExampleSystem}, מסודרות לפי חומרה.`
        },
        {
          id: 'p-retest',
          title: 'עדכון לאחר תיקון באג',
          text: `סיימתי לתקן את הבאג בתסריט #5 במערכת ${primaryExampleSystem}. תעביר אותו ב-tzavman לסטטוס "ניתן לבדוק שוב" ותכתוב הערה קצרה מה תוקן.`
        },
        {
          id: 'p-comment',
          title: 'הוספת תגובה / שאלה לבודק',
          text: `תוסיף תגובה בתסריט #5 במערכת ${primaryExampleSystem} ב-tzavman: "לא הצלחתי לשחזר בסביבת הטסטים, אפשר לפרט באיזה דפדפן ומשתמש זה קרה?"`
        }
      ];

  const toggleGuideSection = (section: Exclude<GuideSection, null>) => {
    setOpenGuideSection((prev) => (prev === section ? null : section));
  };

  useModalUx(true, onClose);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden my-auto modal-card-safe flex flex-col animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Compact Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 sm:py-4 bg-gradient-to-l from-slate-950 via-indigo-950 to-violet-950 text-white border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 sm:p-2.5 rounded-2xl bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold flex items-center gap-2 truncate">
                <span>סוכן AI (MCP)</span>
                <span className="px-2 py-0.5 rounded-md bg-white/10 text-indigo-200 text-[10px] sm:text-[11px] font-bold shrink-0">
                  {roleLabel}
                </span>
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-300 mt-0.5 truncate">
                {currentUserName} • <span className="bidi-isolate">{systemsSummary}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0 transition"
            aria-label="סגור"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean 2-Tab Navigation Bar (only when MCP is enabled) */}
        {tokenResult.ok && (
          <div className="px-4 sm:px-6 pt-3 pb-2.5 bg-slate-50/90 dark:bg-slate-900/90 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/75 dark:bg-slate-800 rounded-2xl">
              <button
                type="button"
                onClick={() => setMainTab('quick')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                  mainTab === 'quick'
                    ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Zap className="w-4 h-4 shrink-0" />
                <span>חיבור מהיר</span>
              </button>
              <button
                type="button"
                onClick={() => setMainTab('guide')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                  mainTab === 'guide'
                    ? 'bg-white dark:bg-slate-700 text-indigo-700 dark:text-indigo-200 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>מדריך ודוגמאות</span>
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4 min-h-0 overflow-y-auto flex-1 modal-scroll-area">
          {!tokenResult.ok ? (
            <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/60 border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-extrabold text-amber-950 dark:text-amber-100">
                  חיבור סוכן AI עדיין לא הופעל
                </h4>
                <p className="text-xs text-amber-800 dark:text-amber-300 max-w-md mx-auto leading-relaxed">
                  {tokenResult.error}
                </p>
              </div>
              {isAdmin && onOpenAdminMcpSetup && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdminMcpSetup();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold shadow-xs cursor-pointer transition"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>הפעל כעת בסביבת מפתח</span>
                </button>
              )}
            </div>
          ) : mainTab === 'quick' ? (
            /* ================================================================
               TAB 1: QUICK CONNECT — Zero clutter, 1-screen copy & go!
               ================================================================ */
            <div className="space-y-3.5">
              {/* Block 1: Script File Download + Path Input (Compact Single Card) */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-black shrink-0">
                      1
                    </span>
                    <span>קובץ החיבור והנתיב במחשב</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadScript}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold shadow-xs cursor-pointer transition shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>הורד tzavman-mcp.mjs</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={scriptPath}
                    onChange={(e) => handleScriptPathChange(e.target.value)}
                    placeholder="C:/Users/YourName/Downloads/tzavman-mcp.mjs"
                    aria-label="נתיב הקובץ tzavman-mcp.mjs במחשב"
                    className={`w-full px-3 py-2 rounded-xl border bg-white dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 transition ${
                      isUsingPlaceholderPath
                        ? 'border-amber-400 dark:border-amber-600 focus:ring-amber-500/30 focus:border-amber-500'
                        : 'border-emerald-400 dark:border-emerald-700 focus:ring-emerald-500/30 focus:border-emerald-500'
                    }`}
                    dir="ltr"
                  />
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    {isUsingPlaceholderPath ? (
                      <span className="flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>הדבק כאן את הנתיב המלא לקובץ שהורדת</span>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>הנתיב מוכן — הקוד למטה מעודכן</span>
                      </span>
                    )}
                    <span className="text-slate-400 dark:text-slate-400 hidden sm:inline">
                      דורש Node.js בלבד
                    </span>
                  </div>
                </div>
              </div>

              {/* Block 2: Client Picker (3 Clean Pills) + Single Code Block + Actions */}
              <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-indigo-600 text-white text-[11px] font-black shrink-0">
                      2
                    </span>
                    <span>בחר סוכן והעתק הגדרה</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRevealToken((prev) => !prev)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition"
                      title={revealToken ? 'הסתר את הטוקן האישי בתצוגה' : 'הצג את הטוקן האישי'}
                    >
                      {revealToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{revealToken ? 'הסתר' : 'הצג טוקן'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy('token-only', personalToken)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer transition"
                    >
                      {copiedId === 'token-only' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-700 dark:text-emerald-400">הועתק!</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>טוקן בלבד</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* 3 Focused Client Pills (Never dumps 2 Claude blocks together!) */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/75 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setActiveClient('antigravity')}
                    className={`py-2 px-2 rounded-lg text-[11px] sm:text-xs font-extrabold transition cursor-pointer truncate ${
                      activeClient === 'antigravity'
                        ? 'bg-white dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Antigravity
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveClient('claude-code')}
                    className={`py-2 px-2 rounded-lg text-[11px] sm:text-xs font-extrabold transition cursor-pointer truncate flex items-center justify-center gap-1 ${
                      activeClient === 'claude-code'
                        ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Terminal className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                    <span>Claude Code</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveClient('claude-desktop')}
                    className={`py-2 px-2 rounded-lg text-[11px] sm:text-xs font-extrabold transition cursor-pointer truncate ${
                      activeClient === 'claude-desktop'
                        ? 'bg-white dark:bg-slate-800 text-amber-700 dark:text-amber-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Claude Desktop
                  </button>
                </div>

                {/* Target file / terminal one-line hint */}
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 px-0.5">
                  <span>יעד ההדבקה:</span>
                  <code className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-mono text-slate-700 dark:text-slate-200 truncate" dir="ltr">
                    {configFileNameHint}
                  </code>
                </div>

                {/* Single Clean Code Block */}
                <pre
                  className={`p-3 rounded-xl bg-slate-950 text-[11px] font-mono overflow-x-auto leading-relaxed border border-slate-800 ${
                    activeClient === 'claude-code'
                      ? 'text-amber-200 whitespace-pre-wrap break-all'
                      : 'text-indigo-200'
                  }`}
                  dir="ltr"
                >
                  {primaryDisplayCode}
                </pre>

                {/* Primary + Optional Inner-Snippet Copy Buttons */}
                <div className={`grid gap-2 ${isJsonClient ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                  <button
                    type="button"
                    onClick={() => handleCopy(`primary-${activeClient}`, primaryCopyText)}
                    className={`py-2.5 px-4 rounded-xl text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-xs cursor-pointer transition ${
                      activeClient === 'antigravity'
                        ? 'bg-indigo-600 hover:bg-indigo-700'
                        : 'bg-amber-600 hover:bg-amber-700'
                    }`}
                  >
                    {copiedId === `primary-${activeClient}` ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>הועתק ללוח!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>{primaryCopyLabel}</span>
                      </>
                    )}
                  </button>

                  {isJsonClient && (
                    <button
                      type="button"
                      onClick={() => handleCopy('entry-snippet', entrySnippetReal)}
                      className="py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-slate-800 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer transition"
                      title="מתאים אם כבר יש לך שרתי MCP אחרים בקובץ"
                    >
                      {copiedId === 'entry-snippet' ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-600" />
                          <span className="text-emerald-700 dark:text-emerald-400">הבלוק הועתק!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" />
                          <span>העתק רק בלוק tzavman-qa</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Subtle Link to Guide Tab + Security One-Liner */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 pt-0.5 text-[11px]">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>טוקן אישי מאובטח (אל תשתף עם אחרים)</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOpenGuideSection('steps');
                    setMainTab('guide');
                  }}
                  className="inline-flex items-center gap-1 font-extrabold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 cursor-pointer transition"
                >
                  <span>פעם ראשונה? למדריך ולדוגמאות</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            /* ================================================================
               TAB 2: GUIDE & EXAMPLES — Clean Accordion (only for those who want it!)
               ================================================================ */
            <div className="space-y-3">
              {/* Compact Role & Permissions Summary */}
              <div className="p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/80 flex items-start gap-2.5 text-xs">
                <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0 leading-relaxed text-indigo-950 dark:text-indigo-200">
                  <div className="font-extrabold">
                    הרשאות הסוכן שלך ({roleLabel}):
                  </div>
                  <div className="text-[11px] text-indigo-900/90 dark:text-indigo-300">
                    {canCreateIssues
                      ? 'צפייה בתקלות, פתיחת תקלות חדשות (כולל צילומי מסך), הוספת תגובות ועדכון סטטוסים.'
                      : 'צפייה בתקלות קיימות, הוספת תגובות ועדכון סטטוסים (פתיחת תקלות שמורה לבודקי QA ומנהלים).'}
                  </div>
                </div>
              </div>

              {/* Accordion 1: Step-by-Step Setup Guide (Matches Selected Client!) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleGuideSection('steps')}
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 text-right hover:bg-slate-50 dark:hover:bg-slate-800/70 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    <FolderOpen className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>איך מחברים שלב-אחר-שלב (דקה אחת)</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openGuideSection === 'steps' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openGuideSection === 'steps' && (
                  <div className="px-4 pb-4 pt-2 space-y-3 text-xs text-slate-700 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 leading-relaxed">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 text-[11px] space-y-1">
                      <div className="font-extrabold text-slate-900 dark:text-slate-100">
                        שלב 1 — הורדת הקובץ והעתקת הנתיב (Windows):
                      </div>
                      <p>
                        הורד את <code className="font-mono font-bold">tzavman-mcp.mjs</code> מלשונית{' '}
                        <strong>חיבור מהיר</strong> ← פתח את תיקיית ההורדות ← לחץ <strong>קליק ימני</strong> על הקובץ ← בחר{' '}
                        <strong>&quot;העתק כנתיב&quot;</strong> (<span dir="ltr">Copy as path</span>) ← והדבק בשדה הנתיב.
                      </p>
                    </div>

                    <div className="space-y-1.5 text-[11px]">
                      <div className="font-extrabold text-slate-900 dark:text-slate-100">
                        שלב 2 — איפה מדביקים את ההגדרה?
                      </div>
                      <ul className="space-y-1.5 list-disc pr-4">
                        <li>
                          <strong>Antigravity:</strong> תפריט <strong>MCP Servers</strong> ←{' '}
                          <strong>Manage MCP Servers</strong> ← <strong>View raw config</strong> (<code className="font-mono">mcp_config.json</code>) ← הדבק, שמור (<kbd className="px-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-[10px]">Ctrl+S</kbd>) ולחץ <strong>Refresh</strong>.
                          <span className="block text-slate-500 dark:text-slate-400 mt-0.5">
                            * אם כבר יש לך שרתי MCP בקובץ — העתק את &quot;רק בלוק tzavman-qa&quot; והדבק בתוך <code className="font-mono">mcpServers</code> אחרי פסיק.
                          </span>
                        </li>
                        <li>
                          <strong>Claude Code:</strong> פתח טרמינל (PowerShell / CMD / Terminal), הדבק את פקודת ה-CLI ולחץ <strong>Enter</strong>. פתח שיחה חדשה וזהו!
                        </li>
                        <li>
                          <strong>Claude Desktop:</strong> היכנס ל-<strong>Settings</strong> ← <strong>Developer</strong> ←{' '}
                          <strong>Edit Config</strong> (<code className="font-mono">claude_desktop_config.json</code>), הדבק, שמור, וסגור לגמרי את האפליקציה (כולל מהסמל ליד השעון) ופתח מחדש.
                        </li>
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => setMainTab('quick')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-extrabold cursor-pointer transition"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>חזור לחיבור מהיר להעתקה</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Accordion 2: First Verification Test + Copyable Prompts */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleGuideSection('prompts')}
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 text-right hover:bg-slate-50 dark:hover:bg-slate-800/70 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>בדיקה ראשונה ודוגמאות מה לכתוב לסוכן</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openGuideSection === 'prompts' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openGuideSection === 'prompts' && (
                  <div className="px-4 pb-4 pt-2 space-y-2.5 border-t border-slate-100 dark:border-slate-800">
                    {/* Quick 5-second test prompt */}
                    <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-extrabold text-emerald-900 dark:text-emerald-300">
                          בדיקה ראשונה (לוודא שהחיבור עובד):
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy('first-test', firstTestPrompt)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold cursor-pointer transition shrink-0"
                        >
                          {copiedId === 'first-test' ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>הועתק!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>העתק</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 font-medium leading-relaxed">
                        &quot;{firstTestPrompt}&quot;
                      </p>
                    </div>

                    {/* Role-tailored prompts */}
                    <div className="space-y-1.5">
                      {rolePrompts.map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-extrabold text-slate-900 dark:text-slate-100">
                              {item.title}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                              &quot;{item.text}&quot;
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopy(item.id, item.text)}
                            className="p-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-slate-800 text-indigo-700 dark:text-indigo-300 border border-slate-200 dark:border-slate-700 cursor-pointer transition shrink-0"
                            title="העתק דוגמה"
                          >
                            {copiedId === item.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Accordion 3: FAQ & Troubleshooting */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleGuideSection('faq')}
                  className="w-full flex items-center justify-between gap-2 px-4 py-3 text-right hover:bg-slate-50 dark:hover:bg-slate-800/70 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                    <HelpCircle className="w-4 h-4 text-amber-500 shrink-0" />
                    <span>שאלות נפוצות ופתרון תקלות</span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      openGuideSection === 'faq' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openGuideSection === 'faq' && (
                  <div className="px-4 pb-4 pt-2 space-y-2.5 text-[11px] text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 leading-relaxed">
                    <div>
                      <strong className="text-slate-900 dark:text-slate-100">
                        הסוכן אומר ש-&quot;node&quot; לא מזוהה?
                      </strong>{' '}
                      יש להתקין Node.js (גרסת LTS) מאתר{' '}
                      <span dir="ltr" className="font-mono text-indigo-600 dark:text-indigo-400">
                        nodejs.org
                      </span>
                      , ואז לפתוח מחדש את Antigravity או Claude.
                    </div>
                    <div>
                      <strong className="text-slate-900 dark:text-slate-100">
                        שיניתי סיסמה או קיבלתי הודעה שהטוקן פג?
                      </strong>{' '}
                      שינוי סיסמה או הסרה מהצוות מבטלים את הטוקן הישן אוטומטית. חזור ללשונית <strong>חיבור מהיר</strong>, העתק את ההגדרה החדשה והדבק במקום הישנה.
                    </div>
                    <div>
                      <strong className="text-slate-900 dark:text-slate-100">
                        אפשר לצרף צילומי מסך דרך הסוכן?
                      </strong>{' '}
                      כן! ציין לסוכן את הנתיב של צילום המסך אצלך במחשב (PNG / JPG / WEBP) והוא יעלה אותו אוטומטית לענן ויצרף לתקלה או לתגובה.
                    </div>
                    <div>
                      <strong className="text-slate-900 dark:text-slate-100">
                        אפשר לשתף את הטוקן שלי עם חבר צוות?
                      </strong>{' '}
                      <strong>לא!</strong> הטוקן אישי ומתעד כל פעולה על שמך. כל חבר צוות מפיק טוקן משלו מתוך החשבון שלו.
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end px-4 sm:px-6 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold cursor-pointer transition"
          >
            סגור
          </button>
        </div>
      </div>
    </div>
  );
};
