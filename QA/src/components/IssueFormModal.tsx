import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  X,
  UploadCloud,
  ClipboardPaste,
  Trash2,
  Check,
  Sparkles,
  AlertCircle,
  PenTool,
  Flame,
  Lock,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  Plus,
  RotateCcw,
  Video,
  Square,
  Film,
  Loader2
} from 'lucide-react';
import {
  PLATFORMS,
  SEVERITIES,
  SEVERITY_CONFIG,
  STATUSES,
  STATUS_CONFIG,
  StdIssue,
  StdPlatform,
  StdSeverity,
  StdStatus
} from '../types/std';
import {
  extractImagesFromClipboardEvent,
  processMediaFile,
  readImagesFromSystemClipboard
} from '../utils/imageUtils';
import {
  formatFileSizeMb,
  getMediaInfo,
  isVideoFile,
  isVideoUrl,
  MAX_INLINE_MEDIA_BYTES,
  MAX_SCREEN_RECORDING_SECONDS,
  validateMediaFile
} from '../utils/mediaUtils';
import {
  getSavedGoogleDriveUrl,
  uploadMediaFileToGoogleDriveDetailed,
  uploadMediaToGoogleDriveDetailed
} from '../services/googleDriveService';
import { saveMediaBlobToCache } from '../utils/idbStorage';
import { MediaThumbnail } from './MediaThumbnail';
import {
  downloadSampleCsvTemplate,
  parseCsvBufferToIssues
} from '../utils/csvImportUtils';
import { PlatformIcon } from './IssueCard';
import { ScreenshotAnnotatorModal } from './ScreenshotAnnotatorModal';
import { LightboxModal } from './LightboxModal';
import { useModalUx } from '../utils/modalViewportAndBack';

interface IssueFormModalProps {
  systems: string[];
  defaultSystem: string;
  suggestedTestCaseId: string;
  editingIssue: StdIssue | null;
  existingIssues?: StdIssue[];
  currentUserDisplay?: string;
  isAdmin?: boolean;
  onImportIssues?: (importedIssues: StdIssue[]) => void;
  onSave: (data: {
    system: string;
    testCaseId: string;
    platform: StdPlatform;
    severity: StdSeverity;
    subject: string;
    description: string;
    status: StdStatus;
    screenshots: string[];
    initialComment?: string;
  }) => void;
  onClose: () => void;
}

export const IssueFormModal: React.FC<IssueFormModalProps> = ({
  systems,
  defaultSystem,
  suggestedTestCaseId,
  editingIssue,
  existingIssues = [],
  currentUserDisplay = 'חבר צוות',
  isAdmin = false,
  onImportIssues,
  onSave,
  onClose
}) => {
  const isEditing = Boolean(editingIssue && editingIssue.id !== '__NEW_FROM_PASTE__');
  const canShowCsvImport = !isEditing && Boolean(onImportIssues);
  const [activeMode, setActiveMode] = useState<'single' | 'csv'>('single');
  const [uploadedCsvFile, setUploadedCsvFile] = useState<{
    name: string;
    buffer: ArrayBuffer;
  } | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [isCsvDragging, setIsCsvDragging] = useState<boolean>(false);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  const availableSystems = systems.length > 0 ? systems : ['כללי'];
  const [system, setSystem] = useState(() => {
    if (editingIssue?.system) return editingIssue.system;
    if (defaultSystem && defaultSystem !== 'HOME' && defaultSystem !== 'ALL') {
      return defaultSystem;
    }
    return '';
  });

  // Compute next sequential ID for target system starting from 1 (natural numeric extraction)
  const getNextIdForSystem = (targetSys: string) => {
    if (!targetSys) return '';
    const sysNums = existingIssues
      .filter((i) => i.system === targetSys)
      .map((i) => {
        const raw = (i.testCaseId || '').trim();
        const match = raw.match(/\d+/);
        return match ? parseInt(match[0], 10) : NaN;
      })
      .filter((n) => !isNaN(n) && n > 0);
    if (sysNums.length === 0) return '1';
    return String(Math.max(...sysNums) + 1);
  };

  const [testCaseId, setTestCaseId] = useState(() => {
    if (isEditing && editingIssue?.testCaseId) {
      return editingIssue.testCaseId;
    }
    const initialSys =
      editingIssue?.system ||
      (defaultSystem && defaultSystem !== 'HOME' && defaultSystem !== 'ALL'
        ? defaultSystem
        : '');
    return getNextIdForSystem(initialSys);
  });

  const handleSystemChange = (newSys: string) => {
    setSystem(newSys);
    if (!isEditing) {
      setTestCaseId(getNextIdForSystem(newSys));
    }
  };
  const [platform, setPlatform] = useState<StdPlatform>(
    editingIssue?.platform || 'מחשב'
  );
  const [severity, setSeverity] = useState<StdSeverity>(
    editingIssue?.severity || 'בינונית'
  );
  const [subject, setSubject] = useState(editingIssue?.subject || '');
  const [description, setDescription] = useState(editingIssue?.description || '');
  const [status, setStatus] = useState<StdStatus>(editingIssue?.status || 'פתוח');
  const [screenshots, setScreenshots] = useState<string[]>(
    editingIssue?.screenshots || []
  );
  const [annotatingIndex, setAnnotatingIndex] = useState<number | null>(null);
  const [previewMediaIndex, setPreviewMediaIndex] = useState<number | null>(null);
  const [initialComment, setInitialComment] = useState('');
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [clipboardHint, setClipboardHint] = useState<string | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [mediaUploadProgress, setMediaUploadProgress] = useState<{
    kind: 'image' | 'gif' | 'video';
    percent: number;
    phase: 'preparing' | 'uploading' | 'processing';
    loadedBytes?: number;
    totalBytes?: number;
  } | null>(null);
  const [isRecordingScreen, setIsRecordingScreen] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const isUploadingMedia = Boolean(mediaUploadProgress);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingCancelledRef = useRef<boolean>(false);

  const supportsScreenRecording = useMemo(() => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    return (
      typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
    );
  }, []);

  const flashMediaNotice = (label: string) => {
    setPasteNotice(label);
    window.setTimeout(() => {
      setPasteNotice((prev) => (prev === label ? null : prev));
    }, 3000);
  };

  const cleanupScreenRecordingResources = () => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      screenStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      recordingCancelledRef.current = true;
      try {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      cleanupScreenRecordingResources();
    };
  }, []);

  // Sync screenshots if editingIssue was opened via global board Ctrl+V
  useEffect(() => {
    if (editingIssue?.screenshots && editingIssue.screenshots.length > 0) {
      setScreenshots(editingIssue.screenshots);
    }
  }, [editingIssue]);

  // Listen to Ctrl + V in capture phase anywhere while modal is open
  useEffect(() => {
    const handleGlobalPaste = async (e: ClipboardEvent) => {
      const images = await extractImagesFromClipboardEvent(e);
      if (images.length > 0) {
        setClipboardHint(null);
        setMediaError(null);
        setScreenshots((prev) => [...prev, ...images]);
        flashMediaNotice('צילום מסך נוסף בהצלחה!');
      }
    };

    document.addEventListener('paste', handleGlobalPaste, true);
    return () => document.removeEventListener('paste', handleGlobalPaste, true);
  }, []);

  const handleDirectClipboardButtonClick = async () => {
    setClipboardHint(null);
    setMediaError(null);
    try {
      const images = await readImagesFromSystemClipboard();
      if (images.length > 0) {
        setScreenshots((prev) => [...prev, ...images]);
        flashMediaNotice('צילום מסך נוסף בהצלחה!');
        return;
      }
    } catch {
      // Clipboard read rejected or not supported
    }

    // If on a phone or tablet: screenshots are saved as files in the phone's gallery!
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setClipboardHint('בטלפון צילום מסך נשמר בגלריה – פותח את תיקיית המדיה לבחירה מהירה...');
      setTimeout(() => {
        fileInputRef.current?.click();
      }, 350);
    } else {
      setClipboardHint('לא נמצאה תמונה בלוח ההעתקה כרגע. צלם מסך או בחר קובץ.');
    }
  };

  const attachMediaFiles = async (rawFiles: FileList | File[]) => {
    const files = Array.from(rawFiles || []);
    if (files.length === 0) return;

    setClipboardHint(null);
    setMediaError(null);

    const hasCloudStorage = Boolean(getSavedGoogleDriveUrl());
    const addedItems: string[] = [];
    let addedVideoCount = 0;
    let addedGifCount = 0;
    const errors: string[] = [];

    try {
      for (const file of files) {
        try {
          const guessKind: 'image' | 'gif' | 'video' = isVideoFile(file)
            ? 'video'
            : file.type === 'image/gif'
            ? 'gif'
            : 'image';

          // For videos with cloud storage connected: validate & stream raw binary chunks directly (up to 150MB, zero Base64 bloat!)
          if (guessKind === 'video' && hasCloudStorage) {
            const validation = validateMediaFile(file, { hasGoogleDrive: true });
            if (!validation.ok) {
              throw new Error(validation.error);
            }
            setMediaUploadProgress({
              kind: 'video',
              percent: 1,
              phase: 'uploading',
              loadedBytes: 0,
              totalBytes: file.size
            });
            const outcome = await uploadMediaFileToGoogleDriveDetailed(file, {
              system: system || 'כללי',
              testCaseId: testCaseId || 'חדש',
              onProgress: ({ percent, phase, loadedBytes, totalBytes }) => {
                setMediaUploadProgress({
                  kind: 'video',
                  percent,
                  phase,
                  loadedBytes,
                  totalBytes: totalBytes ?? file.size
                });
              }
            });
            if (outcome.ok && outcome.url) {
              if (outcome.fileId) {
                // Save original video Blob into IndexedDB cache immediately -> 0ms full-quality playback!
                void saveMediaBlobToCache(outcome.fileId, file, file.type || 'video/mp4');
              }
              addedItems.push(outcome.url);
              addedVideoCount++;
            } else if (file.size <= MAX_INLINE_MEDIA_BYTES) {
              const { dataUrl } = await processMediaFile(file, { hasGoogleDrive: false });
              addedItems.push(dataUrl);
              addedVideoCount++;
              setClipboardHint(
                'ההעלאה לענן נכשלה זמנית — הקובץ צורף מקומית ויסונכרן ברקע.'
              );
            } else {
              errors.push(
                `העלאת הסרטון נכשלה (${outcome.error || 'שגיאת חיבור'}). נסה שוב.`
              );
            }
            continue;
          }

          setMediaUploadProgress({ kind: guessKind, percent: 0, phase: 'preparing' });
          const { dataUrl, kind } = await processMediaFile(file, { hasGoogleDrive: hasCloudStorage });

          if ((kind === 'video' || kind === 'gif') && hasCloudStorage) {
            setMediaUploadProgress({ kind, percent: 2, phase: 'uploading' });
            const outcome = await uploadMediaToGoogleDriveDetailed(dataUrl, {
              system: system || 'כללי',
              testCaseId: testCaseId || 'חדש',
              onProgress: ({ percent, phase }) => {
                setMediaUploadProgress({ kind, percent, phase });
              }
            });
            if (outcome.ok && outcome.url) {
              if (kind === 'video' && outcome.fileId) {
                // Save original video Blob into IndexedDB cache immediately -> 0ms full-quality playback!
                void saveMediaBlobToCache(outcome.fileId, file, file.type || 'video/mp4');
              }
              addedItems.push(outcome.url);
              if (kind === 'video') addedVideoCount++;
              else addedGifCount++;
            } else if (file.size <= MAX_INLINE_MEDIA_BYTES) {
              addedItems.push(dataUrl);
              if (kind === 'video') addedVideoCount++;
              else addedGifCount++;
              setClipboardHint(
                'ההעלאה לענן נכשלה זמנית — הקובץ צורף מקומית ויסונכרן ברקע.'
              );
            } else {
              errors.push(
                `העלאת ${kind === 'video' ? 'הסרטון' : 'קובץ ה-GIF'} נכשלה (${outcome.error || 'שגיאת חיבור'}). נסה שוב.`
              );
            }
          } else {
            addedItems.push(dataUrl);
            if (kind === 'video') addedVideoCount++;
            else if (kind === 'gif') addedGifCount++;
          }
        } catch (err: any) {
          errors.push(err?.message || 'שגיאה בעיבוד הקובץ שנבחר.');
        }
      }
    } finally {
      setMediaUploadProgress(null);
    }

    if (addedItems.length > 0) {
      setScreenshots((prev) => [...prev, ...addedItems]);
      if (addedVideoCount > 0 && addedItems.length === addedVideoCount) {
        flashMediaNotice('הסרטון צורף בהצלחה!');
      } else if (addedGifCount > 0 && addedItems.length === addedGifCount) {
        flashMediaNotice('GIF מונפש צורף בהצלחה!');
      } else {
        flashMediaNotice('המדיה צורפה בהצלחה!');
      }
    }

    if (errors.length > 0) {
      setMediaError(errors[0]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    await attachMediaFiles(files);
    e.target.value = '';
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const files = e.dataTransfer.files;
    if (!files || files.length === 0) return;
    await attachMediaFiles(files);
  };

  const stopScreenRecording = (discard = false) => {
    recordingCancelledRef.current = discard;
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupScreenRecordingResources();
        setIsRecordingScreen(false);
        setRecordingSeconds(0);
      }
    } else {
      cleanupScreenRecordingResources();
      setIsRecordingScreen(false);
      setRecordingSeconds(0);
    }
  };

  const startScreenRecording = async () => {
    if (!supportsScreenRecording || isRecordingScreen || isUploadingMedia) return;
    setMediaError(null);
    setClipboardHint(null);
    recordingCancelledRef.current = false;
    recordedChunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 30 } },
        audio: false
      });

      screenStreamRef.current = stream;

      const candidateMimeTypes = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4'
      ];
      const chosenMimeType =
        candidateMimeTypes.find((mt) => {
          try {
            return MediaRecorder.isTypeSupported(mt);
          } catch {
            return false;
          }
        }) || '';

      const recorderOptions: MediaRecorderOptions = {
        videoBitsPerSecond: 7_500_000,
        ...(chosenMimeType ? { mimeType: chosenMimeType } : {})
      };

      const recorder = new MediaRecorder(stream, recorderOptions);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = recordingCancelledRef.current;
        const chunks = [...recordedChunksRef.current];
        recordedChunksRef.current = [];
        const rawMime = (recorder.mimeType || chosenMimeType || 'video/webm').split(';')[0].trim();
        const safeMime =
          rawMime === 'video/mp4' || rawMime === 'video/quicktime' ? rawMime : 'video/webm';
        const ext = safeMime === 'video/mp4' ? 'mp4' : safeMime === 'video/quicktime' ? 'mov' : 'webm';

        cleanupScreenRecordingResources();
        setIsRecordingScreen(false);
        setRecordingSeconds(0);

        if (wasCancelled || chunks.length === 0) return;

        const blob = new Blob(chunks, { type: safeMime });
        const recordedFile = new File([blob], `screen-recording-${Date.now()}.${ext}`, {
          type: safeMime
        });
        void attachMediaFiles([recordedFile]);
      };

      // If user clicks browser's built-in "Stop sharing" banner, finish and attach cleanly
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.addEventListener('ended', () => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            stopScreenRecording(false);
          }
        });
      }

      recorder.start(250);
      setIsRecordingScreen(true);
      setRecordingSeconds(0);

      let elapsed = 0;
      recordingTimerRef.current = window.setInterval(() => {
        elapsed += 1;
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_SCREEN_RECORDING_SECONDS) {
          stopScreenRecording(false);
        }
      }, 1000);
    } catch (err: any) {
      cleanupScreenRecordingResources();
      setIsRecordingScreen(false);
      setRecordingSeconds(0);
      const errName = String(err?.name || '');
      if (errName !== 'NotAllowedError' && errName !== 'AbortError') {
        setMediaError('לא ניתן להתחיל הקלטת מסך בדפדפן זה. ניתן להעלות קובץ וידאו ישירות מהמחשב.');
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!system.trim() || !testCaseId.trim() || !subject.trim() || !description.trim()) return;

    onSave({
      system,
      testCaseId: testCaseId.trim(),
      platform,
      severity,
      subject: subject.trim(),
      description: description.trim(),
      status,
      screenshots,
      initialComment: initialComment.trim() || undefined
    });
  };

  // Re-evaluate CSV preview automatically whenever file or target system changes
  const csvParseResult = useMemo(() => {
    if (!uploadedCsvFile) return null;
    if (!system.trim()) {
      return { ok: false as const, error: 'נא לבחור מערכת יעד למעלה לפני אישור הייבוא.' };
    }
    return parseCsvBufferToIssues({
      buffer: uploadedCsvFile.buffer,
      fileName: uploadedCsvFile.name,
      targetSystem: system,
      existingIssues,
      currentUserDisplay,
      permittedSystems: availableSystems,
      allowNewSystems: false
    });
  }, [uploadedCsvFile, system, existingIssues, currentUserDisplay, availableSystems]);

  const previewIssues = csvParseResult && csvParseResult.ok ? csvParseResult.issues : [];
  const remappedCount = csvParseResult && csvParseResult.ok ? csvParseResult.remappedToTargetCount : 0;
  const effectiveCsvError =
    csvError || (csvParseResult && !csvParseResult.ok ? csvParseResult.error : null);

  const loadCsvFileObject = (file: File | undefined) => {
    if (!file) return;
    setCsvError(null);
    if (/\.xlsx?$/i.test(file.name)) {
      setUploadedCsvFile(null);
      setCsvError(
        'קובץ זה שמור בפורמט אקסל (.xlsx). באקסל לחץ על "שמור בשם" (Save As) ובחר "CSV UTF-8 (מופרד בפסיקים)" ואז העלה אותו לכאן.'
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const buffer = reader.result as ArrayBuffer;
      setUploadedCsvFile({ name: file.name, buffer });
    };
    reader.onerror = () => {
      setCsvError('לא ניתן לקרוא את הקובץ שנבחר.');
    };
    reader.readAsArrayBuffer(file);
  };

  const handleCsvInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    loadCsvFileObject(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleCsvDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsCsvDragging(false);
    loadCsvFileObject(e.dataTransfer.files?.[0]);
  };

  const handleConfirmCsvImport = () => {
    if (!onImportIssues || previewIssues.length === 0) return;
    onImportIssues(previewIssues);
    onClose();
  };

  useModalUx(true, onClose);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none"
      dir="rtl"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/90 dark:border-slate-800 w-full max-w-2xl my-auto modal-card-safe flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modern Light / Dark-Glass Modal Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-900 dark:text-white border-b border-slate-200/80 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm shadow-blue-600/20 shrink-0">
              {activeMode === 'csv' ? (
                <FileSpreadsheet className="w-4 h-4" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white truncate">
                {isEditing
                  ? `עריכת תקלה - תסריט #${editingIssue?.testCaseId}`
                  : activeMode === 'csv'
                  ? 'ייבוא תסריטי בדיקה מאקסל / CSV'
                  : 'דיווח תקלה חדשה'}
              </h2>
              {activeMode === 'csv' ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  העלה קובץ CSV מאקסל להוספת מספר תסריטי בדיקה בבת אחת
                </p>
              ) : (
                <>
                  <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    להדבקת צילום מסך לחץ{' '}
                    <kbd className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 dark:text-sky-400 font-mono text-[11px]">
                      Ctrl + V
                    </kbd>{' '}
                    במקלדת או צרף מדיה למטה
                  </p>
                  <p className="sm:hidden text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    מלא את פרטי התקלה וצרף צילום מסך או סרטון
                  </p>
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label="סגור"
            title="סגור (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs inside New Issue Modal: Single Issue vs Excel/CSV Import */}
        {canShowCsvImport && (
          <div className="px-4 sm:px-6 pt-3 pb-2.5 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200/75 dark:border-slate-800 shrink-0">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-200/65 dark:bg-slate-800/90">
              <button
                type="button"
                onClick={() => setActiveMode('single')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                  activeMode === 'single'
                    ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-sky-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Plus className="w-4 h-4" />
                <span>תקלה בודדת</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMode('csv')}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs sm:text-sm font-extrabold transition cursor-pointer ${
                  activeMode === 'csv'
                    ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>ייבוא מאקסל / CSV</span>
              </button>
            </div>
          </div>
        )}

        {activeMode === 'csv' && canShowCsvImport ? (
          <div className="p-5 sm:p-6 space-y-4 min-h-0 flex-1 overflow-y-auto modal-scroll-area">
            {/* Target System Selector (scoped strictly to permitted systems) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center justify-between">
                <span>
                  מערכת יעד לייבוא <span className="text-red-500">*</span>
                </span>
                {!system && (
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    חובה לבחור מערכת
                  </span>
                )}
              </label>
              <select
                value={system}
                onChange={(e) => handleSystemChange(e.target.value)}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-bold transition cursor-pointer ${
                  !system
                    ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 ring-2 ring-amber-400/30'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/80 text-slate-900 dark:text-slate-100 focus:ring-emerald-500/30 focus:border-emerald-500'
                }`}
              >
                <option value="" disabled className="text-slate-400 dark:bg-slate-900">
                  -- בחר מערכת לייבוא התקלות --
                </option>
                {availableSystems.map((sys) => (
                  <option key={sys} value={sys} className="dark:bg-slate-900 dark:text-slate-100 font-bold">
                    {sys}
                  </option>
                ))}
              </select>
              {!isAdmin && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  ניתן לייבא תקלות אך ורק למערכות שאושרו עבורך.
                </p>
              )}
            </div>

            {/* Sample Template Download Card (Bonus) */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70">
              <div className="space-y-0.5 min-w-0">
                <div className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                  רוצה תבנית מוכנה לאקסל?
                </div>
                <p className="text-[11px] text-emerald-800/90 dark:text-emerald-300/80 leading-relaxed">
                  עמודות נתמכות: מזהה תסריט, פלטפורמה, חומרה, נושא, מהות השגיאה, סטטוס.
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadSampleCsvTemplate(system || undefined)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 text-xs font-extrabold transition cursor-pointer shrink-0 shadow-2xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>הורד קובץ דוגמה לאקסל</span>
              </button>
            </div>

            {/* CSV Dropzone / Upload Button */}
            <input
              ref={csvFileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvInputChange}
              className="hidden"
            />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsCsvDragging(true);
              }}
              onDragLeave={() => setIsCsvDragging(false)}
              onDrop={handleCsvDrop}
              onClick={() => csvFileInputRef.current?.click()}
              className={`rounded-2xl border-2 border-dashed p-5 sm:p-6 text-center transition cursor-pointer ${
                isCsvDragging
                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                  : 'border-slate-300 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-600 bg-slate-50/70 dark:bg-slate-950/50'
              }`}
            >
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto mb-2.5">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="text-xs sm:text-sm font-extrabold text-slate-800 dark:text-slate-100">
                {uploadedCsvFile
                  ? `נבחר קובץ: ${uploadedCsvFile.name}`
                  : 'לחץ לבחירת קובץ CSV או גרור לכאן'}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                באקסל: שמור בשם ← CSV UTF-8 (מופרד בפסיקים) • עברית ומספור תסריטים מזוהים אוטומטית
              </p>
            </div>

            {/* Error Feedback */}
            {effectiveCsvError && (
              <div className="flex items-start gap-2 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{effectiveCsvError}</span>
              </div>
            )}

            {/* Live Preview before Confirming Import (Bonus) */}
            {previewIssues.length > 0 && (
              <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/80 bg-white dark:bg-slate-950/60 overflow-hidden shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-emerald-50/90 dark:bg-emerald-950/50 border-b border-emerald-200/80 dark:border-emerald-800/70">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      תצוגה מקדימה: {previewIssues.length} תקלות מוכנות לייבוא
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedCsvFile(null);
                      setCsvError(null);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer transition"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>בחר קובץ אחר</span>
                  </button>
                </div>

                {remappedCount > 0 && (
                  <div className="px-4 py-2 bg-amber-50/80 dark:bg-amber-950/40 border-b border-amber-200/70 dark:border-amber-800/60 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    {remappedCount} שורות ללא מערכת מורשית תואמת שויכו אוטומטית למערכת{' '}
                    <span className="bidi-isolate underline">{system}</span>.
                  </div>
                )}

                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {previewIssues.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 font-mono font-bold text-[11px] shrink-0">
                          #{item.testCaseId}
                        </span>
                        <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                          {item.subject}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 text-[11px]">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold bidi-isolate">
                          {item.system}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                          {item.platform}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                {previewIssues.length > 5 && (
                  <div className="px-4 py-2 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-100 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 text-center">
                    + ועוד {previewIssues.length - 5} תקלות נוספות בקובץ
                  </div>
                )}
              </div>
            )}

            {/* CSV Import Footer Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold transition cursor-pointer"
              >
                ביטול
              </button>
              <button
                type="button"
                disabled={previewIssues.length === 0 || !system.trim()}
                onClick={handleConfirmCsvImport}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-white text-sm font-bold shadow-md transition ${
                  previewIssues.length === 0 || !system.trim()
                    ? 'bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-60 shadow-none'
                    : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20 cursor-pointer'
                }`}
              >
                <Check className="w-4 h-4 stroke-[2.5]" />
                <span>
                  {previewIssues.length > 0
                    ? `אשר וייבא ${previewIssues.length} תקלות`
                    : 'אשר וייבא תקלות'}
                </span>
              </button>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 min-h-0 flex-1 overflow-y-auto modal-scroll-area">
          {/* Top Row: System & Test Case ID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center justify-between">
                <span>
                  מערכת <span className="text-red-500">*</span>
                </span>
                {!system && (
                  <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                    חובה לבחור מערכת
                  </span>
                )}
              </label>
              <select
                value={system}
                onChange={(e) => handleSystemChange(e.target.value)}
                className={`w-full px-3.5 py-2.5 rounded-xl border text-sm font-bold transition cursor-pointer ${
                  !system
                    ? 'border-amber-400 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 ring-2 ring-amber-400/30'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/80 text-slate-900 dark:text-slate-100 focus:ring-indigo-500/30 focus:border-indigo-500'
                }`}
              >
                <option value="" disabled className="text-slate-400 dark:bg-slate-900">
                  -- בחר מערכת לתקלה --
                </option>
                {availableSystems.map((sys) => (
                  <option key={sys} value={sys} className="dark:bg-slate-900 dark:text-slate-100 font-bold">
                    {sys}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5 flex items-center justify-between">
                <span>מזהה תסריט בדיקה</span>
                <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-400 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-slate-400 dark:text-slate-400" />
                  <span>מספור אוטומטי</span>
                </span>
              </label>
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-950/80 text-sm font-mono select-none shadow-2xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-400 dark:text-slate-400 font-bold text-xs">תסריט #</span>
                  <span className="text-base font-black text-indigo-700 dark:text-indigo-400">
                    {testCaseId ? testCaseId : 'יש לבחור מערכת'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Platform Selector Pills */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              פלטפורמה <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {PLATFORMS.map((p) => {
                const isSelected = platform === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPlatform(p)}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-bold transition cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <PlatformIcon
                      platform={p}
                      className={`w-4 h-4 ${isSelected ? 'text-white' : 'text-indigo-600 dark:text-indigo-400'}`}
                    />
                    <span className="bidi-isolate">{p}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Status & Severity Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Status Selector Pills */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                סטטוס תקלה <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {STATUSES.map((st) => {
                  const cfg = STATUS_CONFIG[st];
                  const isSelected = status === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatus(st)}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        isSelected
                          ? `${cfg.bgBadge} ${cfg.textBadge} ${cfg.borderBadge} ring-2 ${cfg.activeRing}`
                          : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full ${cfg.dotColor}`} />
                      <span>{st}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Severity Selector Pills */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                חומרת תקלה / עדיפות <span className="text-red-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {SEVERITIES.map((sev) => {
                  const sCfg = SEVERITY_CONFIG[sev];
                  const isSelected = severity === sev;
                  return (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setSeverity(sev)}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        isSelected
                          ? `${sCfg.bgBadge} ${sCfg.textBadge} ${sCfg.borderBadge} ring-2 ring-indigo-500/20`
                          : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {sev === 'קריטית' ? (
                        <Flame className="w-3.5 h-3.5 text-rose-600" />
                      ) : (
                        <span className={`w-2 h-2 rounded-full ${sCfg.dotColor}`} />
                      )}
                      <span>{sev}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Issue Subject */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              נושא התקלה <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="תיאור קצר וממוקד של התקלה..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/80 focus:bg-white dark:focus:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition rtl-safe"
            />
          </div>

          {/* Detailed Error Description */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
              מהות השגיאה ותיאור מפורט <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="פרט את שלבי השחזור, התוצאה שהתקבלה בפועל והתוצאה המצופה..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/80 focus:bg-white dark:focus:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition rtl-safe"
            />
          </div>

          {/* Screenshot / GIF / Video Paste, Upload, Drag-and-Drop & Screen Recorder Zone */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                צילומי מסך, GIF וסרטונים
              </label>
              {pasteNotice && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 dark:text-emerald-400 animate-bounce">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{pasteNotice}</span>
                </span>
              )}
            </div>

            <div
              tabIndex={0}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-2xl p-4 text-center transition focus:outline-none focus:border-indigo-500 focus:bg-indigo-50/30 ${
                isDraggingOver
                  ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/60'
                  : isRecordingScreen
                  ? 'border-rose-500 bg-rose-50/60 dark:bg-rose-950/30'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/mp4,video/webm,video/quicktime"
                multiple
                onChange={handleFileChange}
                className="hidden"
              />

              <div className="flex flex-col items-center justify-center gap-3">
                <div className="hidden sm:block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                  הדבק צילום מסך מהלוח (<kbd className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-100 font-mono text-xs">Ctrl + V</kbd>), גרור תמונה / GIF / וידאו או השתמש בכפתורים:
                </div>
                <div className="sm:hidden text-xs font-bold text-slate-800 dark:text-slate-200">
                  צרף צילום מסך, GIF או סרטון מהגלריה:
                </div>

                {/* Live Screen Recording Banner */}
                {isRecordingScreen ? (
                  <div className="flex flex-wrap items-center justify-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-600/10 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/40">
                    <span className="inline-flex items-center gap-2 text-xs font-extrabold text-rose-700 dark:text-rose-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
                      <span>מקליט מסך</span>
                      <span className="font-mono tabular-nums px-2 py-0.5 rounded-md bg-rose-600 text-white text-[11px]">
                        00:{String(recordingSeconds).padStart(2, '0')} / 00:{MAX_SCREEN_RECORDING_SECONDS}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => stopScreenRecording(false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-sm transition cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5 fill-white" />
                      <span>עצור וצרף</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => stopScreenRecording(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-700 text-xs font-bold transition cursor-pointer"
                    >
                      ביטול
                    </button>
                  </div>
                ) : (
                  /* Action Buttons: 1) Paste from Clipboard, 2) Choose Media File, 3) Record Screen (Desktop) */
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={isUploadingMedia}
                      onClick={handleDirectClipboardButtonClick}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold shadow-sm transition cursor-pointer"
                    >
                      <ClipboardPaste className="w-4 h-4" />
                      <span>הדבק מהלוח</span>
                    </button>

                    <button
                      type="button"
                      disabled={isUploadingMedia}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold transition cursor-pointer"
                    >
                      <UploadCloud className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span>בחר תמונה / GIF / וידאו</span>
                    </button>

                    {supportsScreenRecording && (
                      <button
                        type="button"
                        disabled={isUploadingMedia}
                        onClick={startScreenRecording}
                        className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 disabled:opacity-50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/80 text-xs font-bold transition cursor-pointer"
                        title={`הקלט קליפ מסך קצר עד ${MAX_SCREEN_RECORDING_SECONDS} שניות וצרף ישירות לתקלה`}
                      >
                        <Video className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                        <span>הקלט מסך</span>
                      </button>
                    )}
                  </div>
                )}

                {mediaUploadProgress && (() => {
                  const mediaNoun =
                    mediaUploadProgress.kind === 'video'
                      ? 'סרטון'
                      : mediaUploadProgress.kind === 'gif'
                      ? 'GIF'
                      : 'תמונה';
                  const statusLabel =
                    mediaUploadProgress.phase === 'preparing'
                      ? `מכין ${mediaNoun}...`
                      : mediaUploadProgress.phase === 'processing' || mediaUploadProgress.percent >= 95
                      ? `מעבד ושומר ${mediaNoun}...`
                      : `מעלה ${mediaNoun}... ${mediaUploadProgress.percent}%`;
                  const barPct =
                    mediaUploadProgress.phase === 'preparing'
                      ? 8
                      : Math.max(4, Math.min(100, mediaUploadProgress.percent));
                  const sizeSuffix =
                    mediaUploadProgress.totalBytes &&
                    mediaUploadProgress.totalBytes >= 5 * 1024 * 1024 &&
                    typeof mediaUploadProgress.loadedBytes === 'number'
                      ? ` (${formatFileSizeMb(mediaUploadProgress.loadedBytes)}MB / ${formatFileSizeMb(mediaUploadProgress.totalBytes)}MB)`
                      : '';
                  return (
                    <div className="w-full max-w-md rounded-xl bg-indigo-50/90 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 px-3.5 py-2.5 space-y-2 shadow-2xs">
                      <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-indigo-800 dark:text-indigo-200">
                        <span className="inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-indigo-600 dark:text-sky-400" />
                          <span>{statusLabel}{sizeSuffix}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-indigo-700 dark:text-sky-300">
                          {mediaUploadProgress.phase === 'preparing' ? '…' : `${barPct}%`}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-indigo-200/70 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{ width: `${barPct}%` }}
                          className={`h-full rounded-full bg-gradient-to-l from-sky-500 to-indigo-600 transition-all duration-200 ${
                            mediaUploadProgress.phase === 'processing' ? 'animate-pulse' : ''
                          }`}
                        />
                      </div>
                    </div>
                  );
                })()}

                {mediaError && (
                  <div className="flex items-start gap-2 text-right text-xs font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 max-w-lg">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{mediaError}</span>
                  </div>
                )}

                {clipboardHint && (
                  <div className="flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{clipboardHint}</span>
                  </div>
                )}

                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  נתמך: תמונות, GIF מונפש וסרטוני MP4 / WebM / MOV • לתמונות ניתן ללחוץ "סמן על התמונה"
                </div>
              </div>
            </div>

            {/* Pasted / Uploaded Screenshots & Videos Preview (Click to Preview / Play before Publishing!) */}
            {screenshots.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
                {screenshots.map((src, idx) => {
                  const mediaInfo = getMediaInfo(src);
                  const isVid = Boolean(mediaInfo?.isVideo);
                  return (
                    <div
                      key={idx}
                      role="button"
                      tabIndex={0}
                      onClick={() => setPreviewMediaIndex(idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setPreviewMediaIndex(idx);
                        }
                      }}
                      title={isVid ? 'לחץ לניגון תצוגה מקדימה של הסרטון' : 'לחץ להגדלת צילום המסך'}
                      className="relative group/img rounded-2xl bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 h-36 p-1.5 flex items-center justify-center overflow-hidden cursor-pointer transition shadow-2xs"
                    >
                      <MediaThumbnail
                        src={src}
                        alt={isVid ? `סרטון ${idx + 1}` : `צילום מסך ${idx + 1}`}
                        className="w-full h-full rounded-xl"
                        showBadge={!isVid}
                      />
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 z-10">
                        {isVid ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-950/85 border border-white/20 text-white text-[11px] font-bold shadow pointer-events-none">
                            <Film className="w-3 h-3 text-sky-400" />
                            <span>וידאו</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAnnotatingIndex(idx);
                            }}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600/95 hover:bg-blue-700 text-white text-[11px] font-bold shadow transition cursor-pointer"
                            title="צייר חץ, עיגול או הדגשה על צילום המסך"
                          >
                            <PenTool className="w-3 h-3" />
                            <span>סמן על התמונה</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setScreenshots((prev) => prev.filter((_, i) => i !== idx));
                          }}
                          className="p-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-700 text-white shadow transition cursor-pointer"
                          title={isVid ? 'הסר סרטון' : 'הסר תמונה'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Optional Initial Comment (only when creating new issue) */}
          {(!editingIssue || editingIssue.id === '__NEW_FROM_PASTE__') && (
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                הערה ראשונית
              </label>
              <input
                type="text"
                value={initialComment}
                onChange={(e) => setInitialComment(e.target.value)}
                placeholder="הערה נוספת לצוות..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/80 focus:bg-white dark:focus:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500 transition rtl-safe"
              />
            </div>
          )}

          {/* Form Footer Actions */}
          <div className="flex items-center justify-end gap-2 sm:gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 sm:px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold transition cursor-pointer shrink-0"
            >
              ביטול
            </button>
            <button
              type="submit"
              disabled={
                !system.trim() ||
                !testCaseId.trim() ||
                !subject.trim() ||
                !description.trim() ||
                isUploadingMedia ||
                isRecordingScreen
              }
              className={`flex items-center gap-1.5 sm:gap-2 px-4 sm:px-6 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold shadow-md transition whitespace-nowrap ${
                !system.trim() ||
                !testCaseId.trim() ||
                !subject.trim() ||
                !description.trim() ||
                isUploadingMedia ||
                isRecordingScreen
                  ? 'bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-60 shadow-none'
                  : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20 cursor-pointer'
              }`}
            >
              <Check className="w-4 h-4 stroke-[2.5] shrink-0" />
              <span className="sm:hidden">
                {editingIssue && editingIssue.id !== '__NEW_FROM_PASTE__'
                  ? 'שמור שינויים'
                  : 'פרסם תקלה'}
              </span>
              <span className="hidden sm:inline">
                {editingIssue && editingIssue.id !== '__NEW_FROM_PASTE__'
                  ? 'שמור שינויים וסנכרן לצוות'
                  : 'פרסם תקלה וסנכרן בזמן אמת'}
              </span>
            </button>
          </div>
        </form>
        )}
      </div>

      {/* Built-in Pre-Publish Media Preview Lightbox (Video Playback & Image Zoom) */}
      {previewMediaIndex !== null && screenshots.length > 0 && (
        <LightboxModal
          images={screenshots}
          initialIndex={Math.min(previewMediaIndex, screenshots.length - 1)}
          title={subject.trim() ? `תצוגה מקדימה - ${subject.trim()}` : 'תצוגה מקדימה של מדיה'}
          onClose={() => setPreviewMediaIndex(null)}
        />
      )}

      {/* Built-in Screenshot Annotator Modal (Images only — never videos) */}
      {annotatingIndex !== null &&
        screenshots[annotatingIndex] &&
        !isVideoUrl(screenshots[annotatingIndex]) && (
        <ScreenshotAnnotatorModal
          imageSrc={screenshots[annotatingIndex]}
          onSave={(annotatedUrl) => {
            setScreenshots((prev) =>
              prev.map((item, i) => (i === annotatingIndex ? annotatedUrl : item))
            );
            setAnnotatingIndex(null);
          }}
          onCancel={() => setAnnotatingIndex(null)}
        />
      )}
    </div>
  );
};
