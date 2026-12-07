import React, { useRef, useState } from 'react';
import {
  X,
  DatabaseBackup,
  Download,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  Copy,
  Check,
  ExternalLink,
  Loader2,
  Sparkles,
  Trash2,
  ArrowRight
} from 'lucide-react';
import { StdIssue } from '../types/std';
import {
  downloadSampleCsvTemplate,
  parseCsvBufferToIssues
} from '../utils/csvImportUtils';
import {
  GOOGLE_APPS_SCRIPT_CODE,
  getSavedGoogleDriveSecret,
  getSavedGoogleDriveUrl,
  isDataUrlMedia,
  saveAutoBackupToGoogleDrive,
  setSavedGoogleDriveSecret,
  setSavedGoogleDriveUrl,
  testGoogleDriveConnection,
  uploadMediaToGoogleDrive
} from '../services/googleDriveService';
import { syncService } from '../services/syncService';
import { useModalUx } from '../utils/modalViewportAndBack';

interface AdminBackupModalProps {
  systems: string[];
  archivedSystems: string[];
  issues: StdIssue[];
  activeSystem: string;
  currentUserDisplay: string;
  onRestoreBackup: (data: {
    systems: string[];
    archivedSystems: string[];
    issues: StdIssue[];
  }) => void;
  onImportIssues: (importedIssues: StdIssue[]) => void;
  onBack?: () => void;
  onClose: () => void;
}

export const AdminBackupModal: React.FC<AdminBackupModalProps> = ({
  systems,
  archivedSystems,
  issues,
  activeSystem,
  currentUserDisplay,
  onRestoreBackup,
  onImportIssues,
  onBack,
  onClose
}) => {
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  const [driveUrlInput, setDriveUrlInput] = useState<string>(getSavedGoogleDriveUrl());
  const [driveSecretInput, setDriveSecretInput] = useState<string>(getSavedGoogleDriveSecret());
  const [isConnectedDrive, setIsConnectedDrive] = useState<boolean>(
    Boolean(getSavedGoogleDriveUrl())
  );
  const [driveFolderUrl, setDriveFolderUrl] = useState<string>('');
  const [showScriptInstructions, setShowScriptInstructions] = useState<boolean>(
    !getSavedGoogleDriveUrl()
  );
  const [copiedScript, setCopiedScript] = useState(false);
  const [isTestingDrive, setIsTestingDrive] = useState(false);
  const [isMigratingImages, setIsMigratingImages] = useState(false);
  const [migrationProgress, setMigrationProgress] = useState<string>('');

  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Count how many screenshots are currently Base64 vs already on Google Drive
  const base64ImagesCount = issues.reduce((acc, iss) => {
    const inIssue = (iss.screenshots || []).filter(isDataUrlMedia).length;
    const inComments = (iss.comments || []).filter(
      (c) => c.screenshot && isDataUrlMedia(c.screenshot)
    ).length;
    return acc + inIssue + inComments;
  }, 0);

  const driveImagesCount = issues.reduce((acc, iss) => {
    const inIssue = (iss.screenshots || []).filter((s) => !isDataUrlMedia(s)).length;
    const inComments = (iss.comments || []).filter(
      (c) => c.screenshot && !isDataUrlMedia(c.screenshot)
    ).length;
    return acc + inIssue + inComments;
  }, 0);

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 3000);
    } catch {
      // ignore
    }
  };

  const handleTestAndSaveDrive = async () => {
    const cleaned = driveUrlInput.trim();
    if (!cleaned) {
      setStatusMsg({
        type: 'error',
        text: 'נא להדביק את כתובת ה-Web App של Google Apps Script'
      });
      return;
    }

    const cleanedSecret = driveSecretInput.trim();
    setIsTestingDrive(true);
    setStatusMsg(null);
    const result = await testGoogleDriveConnection(cleaned, cleanedSecret);
    setIsTestingDrive(false);

    if (result.ok) {
      setSavedGoogleDriveUrl(cleaned);
      setSavedGoogleDriveSecret(cleanedSecret);
      setIsConnectedDrive(true);
      if (result.folderUrl) setDriveFolderUrl(result.folderUrl);
      setShowScriptInstructions(false);

      // Sync the protected Google Drive URL & secret inside Firebase private_config (when Firebase Auth is active)
      syncService.syncPrivateDriveConfig(cleaned, cleanedSecret).catch(() => {});

      // Sync the new Google Drive URL to all devices in the team & save initial backup!
      saveAutoBackupToGoogleDrive({ systems, archivedSystems, issues });
      onRestoreBackup({ systems, archivedSystems, issues });

      setStatusMsg({
        type: 'success',
        text: `חובר בהצלחה ל-Google Drive שלך (תיקייה: "${result.folderName || 'צב מן - צילומי מסך וגיבויים'}")! מעכשיו כל צילום מסך מכל מכשיר בצוות יישמר אוטומטית בדרייב שלך.`
      });
    } else {
      setStatusMsg({
        type: 'error',
        text: result.error || 'החיבור ל-Google Drive נכשל'
      });
    }
  };

  const handleMigrateExistingImagesToDrive = async () => {
    if (!getSavedGoogleDriveUrl()) return;
    setIsMigratingImages(true);
    setStatusMsg(null);

    try {
      let migratedCount = 0;
      const updatedIssues: StdIssue[] = [];

      for (let idx = 0; idx < issues.length; idx++) {
        const iss = issues[idx];
        const nextScreenshots: string[] = [];

        for (let sIdx = 0; sIdx < (iss.screenshots || []).length; sIdx++) {
          const sc = iss.screenshots[sIdx];
          if (isDataUrlMedia(sc)) {
            setMigrationProgress(
              `מעלה מדיה ${migratedCount + 1} מתוך ${base64ImagesCount} ל-Google Drive...`
            );
            const url = await uploadMediaToGoogleDrive(sc, {
              system: iss.system,
              testCaseId: `${iss.testCaseId}_${sIdx + 1}`
            });
            if (url !== sc) migratedCount++;
            nextScreenshots.push(url);
          } else {
            nextScreenshots.push(sc);
          }
        }

        const nextComments = [];
        for (const c of iss.comments || []) {
          if (c.screenshot && isDataUrlMedia(c.screenshot)) {
            setMigrationProgress(
              `מעלה מדיה ${migratedCount + 1} מתוך ${base64ImagesCount} ל-Google Drive...`
            );
            const url = await uploadMediaToGoogleDrive(c.screenshot, {
              system: iss.system,
              testCaseId: `${iss.testCaseId}_הערה`
            });
            if (url !== c.screenshot) migratedCount++;
            nextComments.push({ ...c, screenshot: url });
          } else {
            nextComments.push(c);
          }
        }

        updatedIssues.push({
          ...iss,
          screenshots: nextScreenshots,
          comments: nextComments
        });
      }

      onRestoreBackup({
        systems,
        archivedSystems,
        issues: updatedIssues
      });

      setIsMigratingImages(false);
      setMigrationProgress('');
      setStatusMsg({
        type: 'success',
        text: `הועברו בהצלחה ${migratedCount} צילומי מסך ל-Google Drive שלך! המערכת כעת קלה ומהירה פי 10.`
      });
    } catch (err: any) {
      setIsMigratingImages(false);
      setMigrationProgress('');
      setStatusMsg({
        type: 'error',
        text: err?.message || 'שגיאה בהעברת התמונות ל-Google Drive'
      });
    }
  };

  const handleDisconnectDrive = () => {
    setSavedGoogleDriveUrl('');
    setDriveUrlInput('');
    setIsConnectedDrive(false);
    setDriveFolderUrl('');
    onRestoreBackup({ systems, archivedSystems, issues });
    setStatusMsg({
      type: 'success',
      text: 'החיבור ל-Google Drive נותק.'
    });
  };

  const handleDownloadFullJsonBackup = () => {
    const backupPayload = {
      app: 'tzav-man-qa-std',
      exportedAt: new Date().toISOString(),
      systems,
      archivedSystems,
      issues
    };
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tzavman-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg({
      type: 'success',
      text: `קובץ גיבוי מלא (${issues.length} תקלות וכל צילומי המסך) הורד בהצלחה!`
    });
  };

  const handleUploadJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed || !Array.isArray(parsed.issues)) {
          throw new Error('מבנה קובץ הגיבוי אינו תקין');
        }
        onRestoreBackup({
          systems:
            Array.isArray(parsed.systems) && parsed.systems.length > 0
              ? parsed.systems
              : systems,
          archivedSystems: Array.isArray(parsed.archivedSystems)
            ? parsed.archivedSystems
            : archivedSystems,
          issues: parsed.issues
        });
        setStatusMsg({
          type: 'success',
          text: `שוחזרו בהצלחה ${parsed.issues.length} תקלות וכל המערכות מתוך הגיבוי!`
        });
      } catch (err: any) {
        setStatusMsg({
          type: 'error',
          text: err?.message || 'שגיאה בקריאת קובץ הגיבוי JSON'
        });
      }
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  const handleUploadCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const targetSys =
      activeSystem === 'ALL' || activeSystem === 'HOME' || !activeSystem
        ? systems[0] || 'CARGO'
        : activeSystem;

    const reader = new FileReader();
    reader.onload = () => {
      const buffer = reader.result as ArrayBuffer;
      const res = parseCsvBufferToIssues({
        buffer,
        fileName: file.name,
        targetSystem: targetSys,
        existingIssues: issues,
        currentUserDisplay,
        allowNewSystems: true
      });
      if (!res.ok) {
        setStatusMsg({ type: 'error', text: res.error });
        return;
      }
      onImportIssues(res.issues);
      setStatusMsg({
        type: 'success',
        text: `יובאו בהצלחה ${res.issues.length} תסריטים / תקלות (קידוד עברית זוהה אוטומטית) וסונכרנו לכל הצוות!`
      });
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  useModalUx(true, onBack || onClose);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none"
      dir="rtl"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden my-auto modal-card-safe flex flex-col animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between gap-2 px-5 sm:px-6 py-4 bg-slate-900 dark:bg-slate-950 text-white border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer shrink-0"
                title="חזור שלב אחד אחורה"
              >
                <ArrowRight className="w-4 h-4" />
                <span>חזור</span>
              </button>
            )}
            <DatabaseBackup className="w-5 h-5 text-indigo-400 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-base font-extrabold truncate">
                גיבוי, שחזור וייבוא אקסל
              </h3>
              <p className="text-xs text-slate-300 dark:text-slate-400">
                ניהול גיבויים, אחסון תמונות וייבוא תסריטים
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 min-h-0 overflow-y-auto flex-1 modal-scroll-area">
          {statusMsg && (
            <div
              className={`flex items-start gap-2 p-3.5 rounded-xl border text-xs font-bold leading-relaxed ${
                statusMsg.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                  : 'bg-red-50 dark:bg-red-950/60 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              }`}
            >
              {statusMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* 0. Google Drive 5TB Integration Panel */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-indigo-50/90 via-white to-blue-50/80 dark:from-slate-900 dark:via-indigo-950/40 dark:to-slate-900 border-2 border-indigo-200 dark:border-indigo-800/80 space-y-3.5 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black text-slate-900 dark:text-slate-100">
                      אחסון תמונות וגיבויים חיצוני
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                        isConnectedDrive
                          ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                          : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                      }`}
                    >
                      {isConnectedDrive ? 'מחובר ופעיל' : 'לא מחובר'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    שומר אוטומטית צילומי מסך וגיבויים בתיקייה מסודרת לפי מערכת.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowScriptInstructions((prev) => !prev)}
                className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 underline cursor-pointer"
              >
                {showScriptInstructions ? 'הסתר הוראות הגדרה' : 'איך מחברים ב-30 שניות?'}
              </button>
            </div>

            {/* Stats Pill */}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                תמונות השמורות ב-Google Drive: <strong className="text-emerald-700 dark:text-emerald-300">{driveImagesCount}</strong>
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                תמונות מקומיות שממתינות להעברה לדרייב: <strong className="text-indigo-700 dark:text-indigo-300">{base64ImagesCount}</strong>
              </span>
            </div>

            {showScriptInstructions && (
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-100 dark:border-indigo-900/60 space-y-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <div className="font-extrabold text-slate-900 dark:text-slate-100">
                  חיבור חד-פעמי ל-Google Drive שלך (לוקח 40 שניות):
                </div>
                <ol className="list-decimal list-inside space-y-1.5 text-[11px] sm:text-xs">
                  <li>
                    לחץ על הכפתור למטה <strong>"1. העתק קוד סקריפט"</strong> ואז לחץ על{' '}
                    <strong>"2. פתח את Google Apps Script"</strong>.
                  </li>
                  <li>
                    לחץ על <strong>פרויקט חדש (New Project)</strong>, מחק את השורה שכתובה שם והדבק (<strong>Ctrl+V</strong>) את הקוד שהעתקת.
                  </li>
                  <li>
                    לחץ למעלה בכחול על <strong>Deploy (פריסה) &larr; New deployment (פריסה חדשה)</strong>, בחר בסמל גלגל השיניים <strong>Web app (אפליקציית אינטרנט)</strong>.
                  </li>
                  <li>
                    בשדה <strong>Who has access (למי יש גישה)</strong> בחר <strong>Anyone (כל אחד)</strong>, לחץ <strong>Deploy</strong>, אשר הרשאה לחשבון הדרייב שלך, והעתק את כתובת ה-<strong>Web app URL</strong> לכאן למטה!
                  </li>
                </ol>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    {copiedScript ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-300" />
                        <span>הקוד הועתק! כעת הדבק ב-Apps Script</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>1. העתק קוד סקריפט מוכן</span>
                      </>
                    )}
                  </button>

                  <a
                    href="https://script.google.com/home"
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-700 hover:bg-slate-50 dark:hover:bg-slate-600 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold transition"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>2. פתח את Google Apps Script</span>
                  </a>
                </div>
              </div>
            )}

            {/* URL Input & Connect Button */}
            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-200">
                כתובת ה-Web App של Google Drive שלך:
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                  <input
                  type="url"
                  dir="ltr"
                  value={driveUrlInput}
                  onChange={(e) => setDriveUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="flex-1 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 focus:outline-none text-xs font-mono text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400"
                />
                <button
                  type="button"
                  disabled={isTestingDrive}
                  onClick={handleTestAndSaveDrive}
                  className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold shadow-xs transition cursor-pointer shrink-0"
                >
                  {isTestingDrive ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>בודק חיבור...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>בדוק חיבור ושמור לכל הצוות</span>
                    </>
                  )}
                </button>
              </div>
              <div className="pt-1">
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  קוד אימות (אופציונלי):
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={driveSecretInput}
                  onChange={(e) => setDriveSecretInput(e.target.value)}
                  placeholder="אופציונלי"
                  className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 focus:border-indigo-500 focus:outline-none text-xs font-mono text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400"
                />
              </div>
            </div>

            {/* Actions when connected */}
            {isConnectedDrive && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-indigo-100 dark:border-indigo-900/60">
                <div className="flex flex-wrap items-center gap-2">
                  {base64ImagesCount > 0 && (
                    <button
                      type="button"
                      disabled={isMigratingImages}
                      onClick={handleMigrateExistingImagesToDrive}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                      {isMigratingImages ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{migrationProgress || 'מעביר תמונות לדרייב...'}</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>העבר {base64ImagesCount} תמונות קיימות לדרייב כעת</span>
                        </>
                      )}
                    </button>
                  )}

                  {driveFolderUrl && (
                    <a
                      href={driveFolderUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 text-xs font-bold transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>פתח תיקייה ב-Google Drive</span>
                    </a>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleDisconnectDrive}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-red-600 dark:text-rose-400 hover:bg-red-50 dark:hover:bg-rose-950/40 text-[11px] font-bold transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>נתק דרייב</span>
                </button>
              </div>
            )}
          </div>

          {/* 1. Full JSON Backup Download */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              1. הורדת גיבוי מלא למחשב (JSON)
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              שומר קובץ גיבוי מלא הכולל את כל המערכות, הארכיון, {issues.length} התקלות, ההערות וכל צילומי המסך המצורפים.
            </p>
            <button
              type="button"
              onClick={handleDownloadFullJsonBackup}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>הורד קובץ גיבוי מלא כעת</span>
            </button>
          </div>

          {/* 2. Restore from JSON Backup */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              2. שחזור מסד נתונים מקובץ גיבוי (JSON)
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              בחר קובץ גיבוי שהורדת בעבר כדי לשחזר ולסנכרן את כל הנתונים לענן.
            </p>
            <input
              ref={jsonFileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleUploadJsonBackup}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => jsonFileInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold transition cursor-pointer"
            >
              <Upload className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>בחר קובץ גיבוי JSON לשחזור</span>
            </button>
          </div>

          {/* 3. Import Test Cases from CSV */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="text-sm font-extrabold text-slate-900 dark:text-slate-100">
              3. ייבוא תסריטי בדיקה מקובץ Excel / CSV
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              ייבא רשימת תסריטים מקובץ CSV (תומך בקובץ שיוצא מהמערכת או בקובץ עם עמודות:{' '}
              <code className="bg-white dark:bg-slate-900 px-1 rounded border border-slate-200 dark:border-slate-700">מזהה תסריט, נושא, תיאור, פלטפורמה</code>).
            </p>
            <input
              ref={csvFileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleUploadCsvFile}
              className="hidden"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => csvFileInputRef.current?.click()}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>ייבא תסריטים מקובץ CSV</span>
              </button>
              <button
                type="button"
                onClick={() => downloadSampleCsvTemplate()}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>הורד קובץ דוגמה</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end px-6 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-bold cursor-pointer"
          >
            סגור
          </button>
        </div>
      </div>
    </div>
  );
};
