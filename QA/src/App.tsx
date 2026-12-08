import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import {
  ChatTypingUser,
  JoinRequest,
  StdAuditEntry,
  StdComment,
  StdIssue,
  StdPlatform,
  StdSeverity,
  StdStatus,
  SyncStatusInfo,
  SystemChatMessage
} from './types/std';
import { SystemChatDrawer } from './components/SystemChatDrawer';
import { ScrollToTopButton } from './components/ScrollToTopButton';
import {
  doesMessageMentionUser,
  getLastChatReadMap,
  getUnreadCountForSystem,
  saveLastChatReadTime
} from './utils/chatUtils';
import { syncService, isSystemAdminAction } from './services/syncService';
import { Navbar } from './components/Navbar';
import { AppSidebar } from './components/AppSidebar';
import { FilterBar } from './components/FilterBar';
import { IssueCard } from './components/IssueCard';
import { SmartTableView } from './components/SmartTableView';
import { KanbanBoard } from './components/KanbanBoard';
import { MobileBottomNav } from './components/MobileBottomNav';
import { IssueFormModal } from './components/IssueFormModal';
import { LightboxModal } from './components/LightboxModal';
import { FirebaseSetupModal } from './components/FirebaseSetupModal';
import { AdminReportModal } from './components/AdminReportModal';
import { AdminBackupModal } from './components/AdminBackupModal';
import { AdminTeamModal } from './components/AdminTeamModal';
import { AdminSecurityModal } from './components/AdminSecurityModal';
import { AdminQuotaModal } from './components/AdminQuotaModal';
import {
  AdminJoinRequestsModal,
  PendingUndoRejection
} from './components/AdminJoinRequestsModal';
import { AdminSystemManageModal } from './components/AdminSystemManageModal';
import { AdminToolsModal } from './components/AdminToolsModal';
import { McpConnectModal } from './components/McpConnectModal';
import { AdminMcpModal } from './components/AdminMcpModal';
import { AdminDevSettingsModal } from './components/AdminDevSettingsModal';
import { UserProfileModal } from './components/UserProfileModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { NewSystemAccessModal } from './components/NewSystemAccessModal';
import { ExportExcelModal } from './components/ExportExcelModal';
import { SystemActivityModal } from './components/SystemActivityModal';
import {
  canAccessProgressReport,
  computeScopedReportData,
  getRoleDisplayLabel
} from './utils/roleUtils';
import {
  CommandPaletteActionId,
  isCommandPaletteShortcut,
  isSystemAuthorizedForPalette
} from './utils/commandPaletteUtils';
import {
  applyBulkDeleteIssues,
  applyBulkSeverityChange,
  applyBulkStatusChange
} from './utils/bulkActionsUtils';
import { grantNewSystemAccessToMembers } from './utils/newSystemAccessUtils';
import { StagingBanner } from './components/StagingBanner';
import { SystemSelectorHome } from './components/SystemSelectorHome';
import { LoginScreen, AuthenticatedUser } from './components/LoginScreen';
import { PendingApprovalScreen } from './components/PendingApprovalScreen';
import {
  TeamMember,
  getStoredTeamMembers,
  saveStoredTeamMembers,
  mergeCloudTeamMembers,
  saveRememberedLogin
} from './utils/teamMembers';
import { extractImagesFromClipboardEvent } from './utils/imageUtils';
import {
  getNotificationPermissionState,
  loadNotificationPreferences,
  NotificationPreferences,
  registerPwaServiceWorker,
  requestAppNotificationPermission,
  saveNotificationPreferences,
  sendSystemNotification
} from './utils/notificationUtils';
import {
  Plus,
  Radio,
  Sparkles,
  CheckCircle2,
  ClipboardPaste,
  X,
  AlertTriangle,
  Archive,
  RotateCcw,
  Trash2,
  Eye,
  BellRing,
  BellOff,
  Volume2,
  VolumeX,
  Download,
  Smartphone,
  ShieldAlert,
  ShieldCheck,
  FolderPlus,
  Home,
  ArrowLeft,
  ArrowRight,
  Layers,
  ChevronDown,
  Check,
  Flame,
  MessageCircle,
  UserPlus,
  Undo2,
  Clock
} from 'lucide-react';
import { computeUserAuthSignature } from './utils/securityUtils';
import { envStorageKey } from './utils/appEnv';
import {
  loadRecentSystemsMap,
  RecentSystemsMap,
  recordRecentSystem,
  renameRecentSystem,
  sortSystemsByRecency
} from './utils/recentSystems';
import {
  useExitPromptNotice,
  useMobileBackHandler,
  useModalUx
} from './utils/modalViewportAndBack';

const AUTH_STORAGE_KEY = envStorageKey('std_qa_auth_user_v1');
const LAST_ACTIVE_SYSTEM_KEY = envStorageKey('std_qa_last_active_system_v1');
const SHORTCUT_BANNER_STORAGE_KEY = envStorageKey('std_qa_dismissed_shortcut_banner_v1');
const SIDEBAR_OPEN_STORAGE_KEY = envStorageKey('tzavman_sidebar_open_v1');

export function App() {
  const [systems, setSystems] = useState<string[]>([]);
  const [archivedSystems, setArchivedSystems] = useState<string[]>([]);
  const [recentSystemsMap, setRecentSystemsMap] = useState<RecentSystemsMap>(() =>
    loadRecentSystemsMap()
  );
  const touchRecentSystem = useCallback((sys?: string) => {
    if (!sys || sys === 'HOME' || sys === 'ALL') return;
    setRecentSystemsMap((prev) => recordRecentSystem(prev, sys));
  }, []);
  const [activeSystem, setActiveSystem] = useState<string>(() => {
    try {
      // Persist active system per tab/session (keeps reload seamless while fresh mobile app launches start cleanly on Home)
      const saved = sessionStorage.getItem(LAST_ACTIVE_SYSTEM_KEY);
      if (saved && saved !== 'HOME' && saved !== 'ALL') {
        return saved;
      }
    } catch {}
    return 'HOME';
  });
  const [issues, setIssues] = useState<StdIssue[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatusInfo>(syncService.getStatus());

  // Authenticated User State — hydrated strictly from verified Firebase Auth + std_users/{uid} (never pre-hydrated from localStorage)
  const [authUser, setAuthUser] = useState<AuthenticatedUser | null>(null);
  const [waitingFirebaseUser, setWaitingFirebaseUser] = useState<{
    uid: string;
    email: string;
  } | null>(null);
  const [ownJoinRequest, setOwnJoinRequest] = useState<JoinRequest | null>(() =>
    syncService.getOwnJoinRequest()
  );
  const [adminJoinRequests, setAdminJoinRequests] = useState<JoinRequest[]>(() =>
    syncService.getAdminJoinRequests()
  );
  const [pendingUndoRejections, setPendingUndoRejections] = useState<PendingUndoRejection[]>([]);
  const undoRejectionTimersRef = useRef<Record<string, number>>({});
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authTakingLong, setAuthTakingLong] = useState<boolean>(false);
  const [isRecoveringAuth, setIsRecoveringAuth] = useState<boolean>(false);
  const [syncDisconnectedLong, setSyncDisconnectedLong] = useState<boolean>(false);
  const [isManualReconnecting, setIsManualReconnecting] = useState<boolean>(false);

  useEffect(() => {
    if (authReady) {
      setAuthTakingLong(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setAuthTakingLong(true);
    }, 8500);
    return () => window.clearTimeout(timer);
  }, [authReady]);

  useEffect(() => {
    if (!authUser || syncStatus.connected) {
      setSyncDisconnectedLong(false);
      setIsManualReconnecting(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setSyncDisconnectedLong(true);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [authUser, syncStatus.connected]);

  // Dismissible banners state (remembers dismissal per user session until logout)
  const [showShortcutBanner, setShowShortcutBanner] = useState<boolean>(() => {
    try {
      const isDismissed = localStorage.getItem(SHORTCUT_BANNER_STORAGE_KEY);
      if (isDismissed === 'true') {
        return false;
      }
    } catch {}
    return true;
  });
  const [dismissedLastEventText, setDismissedLastEventText] = useState<string | null>(null);

  const handleDismissShortcutBanner = () => {
    setShowShortcutBanner(false);
    try {
      localStorage.setItem(SHORTCUT_BANNER_STORAGE_KEY, 'true');
    } catch {}
  };

  // PWA Install Prompt & Notification Preferences State
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() =>
    loadNotificationPreferences()
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    return getNotificationPermissionState() === 'granted';
  });
  const [isInstallModalOpen, setIsInstallModalOpen] = useState<boolean>(false);

  // Theme State (Dark / Light Mode)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('tzavman_theme');
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('tzavman_theme', theme);
    } catch {}
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  // Filters & View Mode (Default is Smart Table 'table' for everyone)
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState<StdPlatform | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<StdStatus | 'ALL'>('ALL');
  const [quickPreset, setQuickPreset] = useState<'ALL' | 'MY_ISSUES' | 'CRITICAL'>('ALL');
  const [viewMode, setViewMode] = useState<'cards' | 'table' | 'kanban'>('table');

  // Modals State
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [editingIssue, setEditingIssue] = useState<StdIssue | null>(null);
  const [isFirebaseModalOpen, setIsFirebaseModalOpen] = useState(false);
  const [lightboxData, setLightboxData] = useState<{
    images: string[];
    index: number;
    title: string;
  } | null>(null);

  // Confirmation, Archive, Admin Report & Backup Modals
  const [issueToDelete, setIssueToDelete] = useState<StdIssue | null>(null);
  const [systemToRemove, setSystemToRemove] = useState<string | null>(null);
  const [systemToManage, setSystemToManage] = useState<string | null>(null);
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState<boolean>(false);
  const [isAdminReportOpen, setIsAdminReportOpen] = useState<boolean>(false);
  const [reportOpenedFromAdminTools, setReportOpenedFromAdminTools] = useState<boolean>(false);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState<boolean>(false);
  const [isAdminBackupOpen, setIsAdminBackupOpen] = useState<boolean>(false);
  const [isTeamModalOpen, setIsTeamModalOpen] = useState<boolean>(false);
  const [isAdminSecurityOpen, setIsAdminSecurityOpen] = useState<boolean>(false);
  const [isAdminQuotaOpen, setIsAdminQuotaOpen] = useState<boolean>(false);
  const [isJoinRequestsModalOpen, setIsJoinRequestsModalOpen] = useState<boolean>(false);
  const [isAdminToolsOpen, setIsAdminToolsOpen] = useState<boolean>(false);
  const [adminToolsInitialView, setAdminToolsInitialView] = useState<'main' | 'dev'>('main');
  const [isDevVaultUnlocked, setIsDevVaultUnlocked] = useState<boolean>(false);
  const [isMcpModalOpen, setIsMcpModalOpen] = useState<boolean>(false);
  const [isAdminMcpOpen, setIsAdminMcpOpen] = useState<boolean>(false);
  const [isAdminDevSettingsOpen, setIsAdminDevSettingsOpen] = useState<boolean>(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState<boolean>(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);
  const [joinRequestsReturnTo, setJoinRequestsReturnTo] = useState<'tools' | 'team' | null>(null);
  const [archiveReturnToTools, setArchiveReturnToTools] = useState<boolean>(false);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>(() => getStoredTeamMembers());

  // Live Notification Toast & Highlight
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [highlightedIssueId, setHighlightedIssueId] = useState<string | null>(null);

  // Collapsible Sidebar (Desktop persisted in localStorage) + Mobile Slide-Over Drawer
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(SIDEBAR_OPEN_STORAGE_KEY);
      if (saved === '0' || saved === 'false') return false;
      if (saved === '1' || saved === 'true') return true;
    } catch {
      // ignore storage errors
    }
    return true;
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [newSystemAccessTarget, setNewSystemAccessTarget] = useState<string | null>(null);
  const [isStandalonePwa, setIsStandalonePwa] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      const mq = window.matchMedia?.('(display-mode: standalone)')?.matches;
      const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
      return Boolean(mq || iosStandalone);
    } catch {
      return false;
    }
  });

  const handleToggleDesktopSidebar = useCallback(() => {
    setIsDesktopSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_OPEN_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleExpandDesktopSidebar = useCallback(() => {
    setIsDesktopSidebarOpen(true);
    try {
      localStorage.setItem(SIDEBAR_OPEN_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const handleTriggerSidebarInstall = useCallback(async () => {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice?.outcome === 'accepted') {
          setDeferredInstallPrompt(null);
          setIsStandalonePwa(true);
        }
        return;
      } catch {
        // fallback to install modal below
      }
    }
    setIsInstallModalOpen(true);
  }, [deferredInstallPrompt]);

  // Mobile Back button / swipe-back support for system view, App-level inline modals & Double-Back to Exit
  const showExitPrompt = useExitPromptNotice();
  useMobileBackHandler(
    Boolean(authUser && activeSystem && activeSystem !== 'HOME'),
    () => handleSelectSystem('HOME')
  );
  useModalUx(isInstallModalOpen, () => setIsInstallModalOpen(false));
  useModalUx(Boolean(issueToDelete), () => setIssueToDelete(null));
  useModalUx(isArchiveModalOpen, () => {
    setIsArchiveModalOpen(false);
    if (archiveReturnToTools) {
      setArchiveReturnToTools(false);
      setAdminToolsInitialView('main');
      setIsAdminToolsOpen(true);
    }
  });
  const prevIssuesRef = useRef<StdIssue[]>([]);
  const hasLoadedInitialStateRef = useRef<boolean>(false);

  // Per-System Group Chat State & Live Refs
  const [chatsBySystem, setChatsBySystem] = useState<Record<string, SystemChatMessage[]>>(() =>
    syncService.getAllChats()
  );
  const [typingBySystem, setTypingBySystem] = useState<Record<string, ChatTypingUser[]>>({});
  const [isChatDrawerOpen, setIsChatDrawerOpen] = useState<boolean>(false);
  const [chatReadTimestamps, setChatReadTimestamps] = useState<Record<string, number>>(() =>
    getLastChatReadMap()
  );
  const [chatInitialLastReadAt, setChatInitialLastReadAt] = useState<number>(0);
  const [chatDraftSeed, setChatDraftSeed] = useState<{ tag: string; nonce: number } | null>(null);

  // Find current logged in member's record to get latest allowed systems & team-lead status in real-time
  const currentMember = useMemo(() => {
    if (!authUser) return null;
    return teamMembers.find(
      (m) =>
        (authUser.uid && m.uid && m.uid === authUser.uid) ||
        m.fullName.trim().toLowerCase() === authUser.fullName.trim().toLowerCase()
    );
  }, [authUser, teamMembers]);

  const isAdmin = Boolean(authUser?.isAdmin);
  const currentUserName = authUser?.fullName || 'חבר צוות';
  const currentUserRole = isAdmin ? 'admin' : authUser?.role || 'qa';
  const currentUserIsTeamLead =
    !isAdmin &&
    Boolean(
      currentMember
        ? syncStatus.connected
          ? currentMember.isTeamLead
          : currentMember.isTeamLead || authUser?.isTeamLead
        : authUser?.isTeamLead
    );
  const canViewProgressReport = canAccessProgressReport(
    currentUserRole,
    currentUserIsTeamLead,
    isAdmin
  );
  const userTeamTitle = getRoleDisplayLabel(currentUserRole, currentUserIsTeamLead, isAdmin);
  const formattedUserDisplay = `${currentUserName} ${userTeamTitle}`;
  // QA testers (including QA Team Leads) and Admins can create/edit issues; Developers (including Dev Team Leads) only update status and add comments
  const canCreateOrEdit = Boolean(authUser && (authUser.isAdmin || authUser.role === 'qa'));

  const activeSystemRef = useRef<string>(activeSystem);
  const isChatDrawerOpenRef = useRef<boolean>(isChatDrawerOpen);
  const currentUserNameRef = useRef<string>(currentUserName);
  const allowedSystemsRef = useRef<string[] | null>(null);
  const isAuthenticatedRef = useRef<boolean>(Boolean(authUser));

  useEffect(() => {
    activeSystemRef.current = activeSystem;
  }, [activeSystem]);
  useEffect(() => {
    isChatDrawerOpenRef.current = isChatDrawerOpen;
  }, [isChatDrawerOpen]);
  useEffect(() => {
    currentUserNameRef.current = currentUserName;
  }, [currentUserName]);
  useEffect(() => {
    isAuthenticatedRef.current = Boolean(authUser);
    if (!authUser || !authUser.isAdmin) {
      setIsDevVaultUnlocked(false);
      setIsAdminDevSettingsOpen(false);
    }
    if (!authUser) {
      setIsAdminReportOpen(false);
      setReportOpenedFromAdminTools(false);
      setIsActivityModalOpen(false);
    }
  }, [authUser]);

  // Register Service Worker and capture PWA install prompt
  useEffect(() => {
    registerPwaServiceWorker();

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  useEffect(() => {
    // Wipe any legacy pre-Firebase auth cache immediately on startup
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    } catch {}

    syncService.init();

    const unsubFirebaseAuth = syncService.subscribeFirebaseAuth((profile, rawUser, initialized) => {
      if (!syncService.isFirebaseAuthRequired()) {
        setAuthReady(true);
        return;
      }
      if (!initialized) return;
      setAuthReady(true);
      if (!rawUser) {
        setWaitingFirebaseUser(null);
        setAuthUser(null);
        setSystems([]);
        setIssues([]);
        try {
          localStorage.removeItem(AUTH_STORAGE_KEY);
        } catch {}
        return;
      }
      if (!profile) {
        // Signed in to Firebase Auth but not yet approved in std_users -> Waiting Room Home Page (0 data access!)
        setWaitingFirebaseUser({ uid: rawUser.uid, email: rawUser.email || '' });
        setAuthUser(null);
        setSystems([]);
        setIssues([]);
        try {
          localStorage.removeItem(AUTH_STORAGE_KEY);
        } catch {}
        return;
      }
      setWaitingFirebaseUser(null);
      const parts = profile.fullName.trim().split(/\s+/);
      const isServerAdmin = profile.role === 'admin';
      const syncedUser: AuthenticatedUser = {
        firstName: parts[0] || profile.fullName,
        lastName: parts.slice(1).join(' ') || '',
        fullName: profile.fullName.trim(),
        role: isServerAdmin ? 'admin' : profile.role,
        ...(!isServerAdmin && profile.isTeamLead ? { isTeamLead: true } : {}),
        isAdmin: isServerAdmin,
        uid: profile.uid,
        email: profile.email,
        allowedSystems:
          !isServerAdmin && Array.isArray(profile.allowedSystems) && profile.allowedSystems.length > 0
            ? profile.allowedSystems
            : undefined
      };
      syncedUser.authSignature = computeUserAuthSignature(syncedUser);
      setAuthUser(syncedUser);
    });

    const unsubOwnJoinRequest = syncService.subscribeOwnJoinRequest((req) => {
      setOwnJoinRequest(req);
    });

    const unsubRealtimeApproval = syncService.subscribeRealtimeApproval((approvedProfile) => {
      const roleHe = getRoleDisplayLabel(approvedProfile.role, approvedProfile.isTeamLead);
      setLiveToast(`🎉 אושרת למערכת ע״י המנהל בתור ${roleHe}! ברוך הבא לצב מן!`);
      setTimeout(() => setLiveToast(null), 7000);
      const activePrefs = loadNotificationPreferences();
      if (getNotificationPermissionState() === 'granted' || activePrefs.enabled) {
        sendSystemNotification(
          '🎉 אושרת למערכת "צב מן"!',
          `אושרת ע״י המנהל בתור ${roleHe}. סביבת העבודה פתוחה עבורך עכשיו!`,
          activePrefs.soundEnabled
        );
      }
    });

    const unsubAdminJoinRequests = syncService.subscribeAdminJoinRequests((list, newlyArrived) => {
      setAdminJoinRequests(list);
      if (newlyArrived) {
        setLiveToast(
          `🔔 בקשת הצטרפות חדשה מ-${newlyArrived.fullName} (ניסיון ${newlyArrived.attemptNumber}/3) — ממתין לאישור מנהל!`
        );
        setTimeout(() => setLiveToast(null), 6500);
        const activePrefs = loadNotificationPreferences();
        if (activePrefs.enabled || getNotificationPermissionState() === 'granted') {
          sendSystemNotification(
            '🔔 בקשת הצטרפות חדשה ב"צב מן"',
            `${newlyArrived.fullName} (${newlyArrived.email}) מבקש אישור כניסה למערכת — בחר תפקיד בודק QA או מפתח.`,
            activePrefs.soundEnabled
          );
        }
      }
    });

    const unsubState = syncService.subscribeState((state, isRemoteUpdate) => {
      if (isRemoteUpdate && hasLoadedInitialStateRef.current && state.issues.length > 0) {
        const activePrefs = loadNotificationPreferences();

        // Detect if a brand new issue was added!
        const newlyAddedIssue = state.issues.find(
          (incoming) => !prevIssuesRef.current.some((p) => p.id === incoming.id)
        );

        if (newlyAddedIssue) {
          setHighlightedIssueId(newlyAddedIssue.id);
          setTimeout(() => setHighlightedIssueId(null), 3500);
          if (activePrefs.enabled && activePrefs.notifyOnNewIssue) {
            sendSystemNotification(
              `🚨 תקלה חדשה עלתה ב"צב מן" (${newlyAddedIssue.system})`,
              `תסריט #${newlyAddedIssue.testCaseId}: ${newlyAddedIssue.subject} • דווח ע"י ${newlyAddedIssue.createdBy}`,
              activePrefs.soundEnabled
            );
          }
        } else {
          const changed = state.issues.find((incoming) => {
            const prev = prevIssuesRef.current.find((p) => p.id === incoming.id);
            return prev && prev.updatedAt !== incoming.updatedAt;
          });
          if (changed) {
            setHighlightedIssueId(changed.id);
            setTimeout(() => setHighlightedIssueId(null), 3000);

            const prev = prevIssuesRef.current.find((p) => p.id === changed.id);
            if (prev && activePrefs.enabled) {
              if (prev.status !== changed.status && activePrefs.notifyOnStatusChange) {
                sendSystemNotification(
                  `🔄 עדכון סטטוס ב"צב מן" (${changed.system})`,
                  `תסריט #${changed.testCaseId} עבר לסטטוס "${changed.status}"`,
                  activePrefs.soundEnabled
                );
              } else if (
                (changed.comments?.length || 0) > (prev.comments?.length || 0) &&
                activePrefs.notifyOnNewComment
              ) {
                const latestComment = changed.comments[changed.comments.length - 1];
                sendSystemNotification(
                  `💬 הערה חדשה בתסריט #${changed.testCaseId} (${changed.system})`,
                  `${latestComment.author}: ${latestComment.text}`,
                  activePrefs.soundEnabled
                );
              }
            }
          }
        }

        if (state.lastAction && !isSystemAdminAction(state.lastAction)) {
          setLiveToast(`${state.lastUpdatedBy || 'חבר צוות'}: ${state.lastAction}`);
          setTimeout(() => setLiveToast(null), 4000);
        }
      }

      hasLoadedInitialStateRef.current = true;
      prevIssuesRef.current = state.issues;
      setSystems(state.systems);
      setArchivedSystems(state.archivedSystems || []);
      setIssues(state.issues);

      if (state.teamMembers && state.teamMembers.length > 0) {
        try {
          const mergedMembers = mergeCloudTeamMembers(state.teamMembers);
          setTeamMembers(mergedMembers);
        } catch {
          // ignore
        }
      }
    });

    const unsubStatus = syncService.subscribeStatus((status) => {
      setSyncStatus(status);
    });

    const unsubChat = syncService.subscribeChat((nextChats, incomingNewMsg) => {
      setChatsBySystem(nextChats);

      if (!incomingNewMsg || !isAuthenticatedRef.current) return;

      const allowed = allowedSystemsRef.current;
      if (allowed && !allowed.includes(incomingNewMsg.system)) {
        return;
      }

      const selfName = currentUserNameRef.current.trim().toLowerCase();
      if (incomingNewMsg.author.trim().toLowerCase() === selfName) {
        return;
      }

      const viewingThisChat =
        isChatDrawerOpenRef.current && activeSystemRef.current === incomingNewMsg.system;
      if (viewingThisChat) {
        setChatReadTimestamps(saveLastChatReadTime(incomingNewMsg.system, incomingNewMsg.createdAt));
        return;
      }

      const activePrefs = loadNotificationPreferences();
      const isMention = doesMessageMentionUser(incomingNewMsg, currentUserNameRef.current);
      const isMutedSystem = (activePrefs.mutedChatSystems || []).includes(incomingNewMsg.system);
      const shouldSendNotif =
        activePrefs.enabled &&
        (isMention || (activePrefs.notifyOnChatMessages && !isMutedSystem));

      if (shouldSendNotif) {
        const title = isMention
          ? `📣 תויגת בצ׳אט צוות (${incomingNewMsg.system})`
          : `💬 הודעה חדשה בצ׳אט (${incomingNewMsg.system})`;
        const preview = incomingNewMsg.text
          ? `${incomingNewMsg.author}: ${incomingNewMsg.text}`
          : `${incomingNewMsg.author}: 📷 שלח צילום מסך`;
        sendSystemNotification(title, preview, activePrefs.soundEnabled);
      }

      if (isMention || !isMutedSystem) {
        const toastPreview = incomingNewMsg.text
          ? incomingNewMsg.text.slice(0, 60)
          : '📷 צילום מסך חדש';
        setLiveToast(
          `${isMention ? '📣' : '💬'} [${incomingNewMsg.system}] ${incomingNewMsg.author}: ${toastPreview}`
        );
        setTimeout(() => setLiveToast(null), 4000);
      }
    });

    const unsubTyping = syncService.subscribeTyping((nextTyping) => {
      setTypingBySystem(nextTyping);
    });

    return () => {
      unsubFirebaseAuth();
      unsubOwnJoinRequest();
      unsubRealtimeApproval();
      unsubAdminJoinRequests();
      unsubState();
      unsubStatus();
      unsubChat();
      unsubTyping();
    };
  }, []);

  // Quick global Ctrl+V paste on the main board (Only for QA testers & Admin!)
  useEffect(() => {
    const handleBoardPaste = async (e: ClipboardEvent) => {
      if (!authUser || !canCreateOrEdit) return;
      if (
        isIssueModalOpen ||
        isFirebaseModalOpen ||
        lightboxData ||
        issueToDelete ||
        systemToRemove ||
        isArchiveModalOpen ||
        isInstallModalOpen ||
        isAdminReportOpen ||
        isAdminBackupOpen ||
        isTeamModalOpen ||
        isAdminSecurityOpen ||
        isAdminQuotaOpen ||
        isJoinRequestsModalOpen ||
        isAdminToolsOpen ||
        isMcpModalOpen ||
        isAdminMcpOpen ||
        isAdminDevSettingsOpen ||
        isProfileModalOpen ||
        isExportModalOpen ||
        isActivityModalOpen ||
        isChatDrawerOpen ||
        systemToManage
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const pastedImages = await extractImagesFromClipboardEvent(e);
      if (pastedImages.length > 0) {
        if (visibleSystems.length === 0) {
          alert('לא ניתן להדביק תקלה – אין מערכות פעילות או מורשות במערכת.');
          return;
        }
        const targetSys = activeSystem === 'ALL' ? visibleSystems[0] : activeSystem;
        const nextId = getNextTestCaseIdForSystem(targetSys);
        setEditingIssue({
          id: '__NEW_FROM_PASTE__',
          system: targetSys,
          testCaseId: nextId,
          platform: 'מחשב',
          subject: '',
          description: '',
          status: 'פתוח',
          screenshots: pastedImages,
          comments: [],
          createdBy: formattedUserDisplay,
          createdAt: Date.now(),
          updatedAt: Date.now()
        });
        setIsIssueModalOpen(true);
      }
    };

    window.addEventListener('paste', handleBoardPaste);
    return () => window.removeEventListener('paste', handleBoardPaste);
  }, [
    authUser,
    canCreateOrEdit,
    isIssueModalOpen,
    isFirebaseModalOpen,
    lightboxData,
    issueToDelete,
    systemToRemove,
    isArchiveModalOpen,
    isInstallModalOpen,
    isAdminReportOpen,
    isAdminBackupOpen,
    isTeamModalOpen,
    isAdminSecurityOpen,
    isAdminQuotaOpen,
    isJoinRequestsModalOpen,
    isAdminToolsOpen,
    isMcpModalOpen,
    isAdminMcpOpen,
    isAdminDevSettingsOpen,
    isProfileModalOpen,
    isExportModalOpen,
    isActivityModalOpen,
    isChatDrawerOpen,
    systemToManage,
    activeSystem,
    systems,
    issues,
    formattedUserDisplay
  ]);

  const handleLoginSuccess = (user: AuthenticatedUser) => {
    setAuthReady(true);
    setAuthUser(user);
    setShowShortcutBanner(true);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(SHORTCUT_BANNER_STORAGE_KEY);
    } catch {}
  };

  const handleSaveTeamMembers = (
    updated: TeamMember[],
    renameInfo?: { oldName: string; newName: string }
  ) => {
    setTeamMembers(updated);
    saveStoredTeamMembers(updated);

    let nextIssues = issues;
    const renameStats = { issues: 0, comments: 0, audits: 0 };

    if (renameInfo && renameInfo.oldName.trim() !== renameInfo.newName.trim()) {
      const oldName = renameInfo.oldName.trim();
      const newName = renameInfo.newName.trim();

      nextIssues = issues.map((iss) => {
        let changed = false;
        let createdBy = iss.createdBy;
        if (iss.createdBy && (iss.createdBy.trim() === oldName || iss.createdBy.includes(oldName))) {
          createdBy = iss.createdBy.replace(oldName, newName);
          changed = true;
          renameStats.issues++;
        }

        let comments = iss.comments;
        if (Array.isArray(iss.comments) && iss.comments.length > 0) {
          let commentsChanged = false;
          comments = iss.comments.map((c) => {
            if (c.author && (c.author.trim() === oldName || c.author.includes(oldName))) {
              commentsChanged = true;
              renameStats.comments++;
              return { ...c, author: c.author.replace(oldName, newName) };
            }
            return c;
          });
          if (commentsChanged) changed = true;
        }

        let auditLog = iss.auditLog;
        if (Array.isArray(iss.auditLog) && iss.auditLog.length > 0) {
          let auditChanged = false;
          auditLog = iss.auditLog.map((a) => {
            if (a.actor && (a.actor.trim() === oldName || a.actor.includes(oldName))) {
              auditChanged = true;
              renameStats.audits++;
              return { ...a, actor: a.actor.replace(oldName, newName) };
            }
            return a;
          });
          if (auditChanged) changed = true;
        }

        if (changed) {
          return {
            ...iss,
            createdBy,
            comments,
            auditLog,
            updatedAt: Date.now()
          };
        }
        return iss;
      });

      setIssues(nextIssues);

      // If current logged-in user is the renamed member, update session
      if (authUser && authUser.fullName.trim() === oldName) {
        const parts = newName.split(/\s+/);
        const updatedAuth: AuthenticatedUser = {
          ...authUser,
          firstName: parts[0] || newName,
          lastName: parts.slice(1).join(' ') || '',
          fullName: newName
        };
        updatedAuth.authSignature = computeUserAuthSignature(updatedAuth);
        setAuthUser(updatedAuth);
        saveRememberedLogin(newName, true);
      }
    }

    const toastText =
      renameInfo && renameInfo.oldName.trim() !== renameInfo.newName.trim()
        ? `✏️ עודכן שם איש צוות מ-${renameInfo.oldName} ל-${renameInfo.newName} (סונכרנו ${renameStats.issues} דיווחים ו-${renameStats.comments} הערות)`
        : 'עדכון רשימת חברי צוות והרשאות';

    const effectiveActorForSave =
      renameInfo && authUser && authUser.fullName.trim() === renameInfo.oldName.trim()
        ? renameInfo.newName.trim()
        : currentUserName;

    syncService.syncTeamMemberAccessProfiles(updated).catch(() => {});

    syncService.pushStateToCloud(
      {
        systems,
        archivedSystems,
        issues: nextIssues,
        teamMembers: updated
      },
      toastText,
      effectiveActorForSave
    );
  };

  const handleLogoutUser = () => {
    Object.values(undoRejectionTimersRef.current).forEach((timerId) => window.clearTimeout(timerId));
    undoRejectionTimersRef.current = {};
    setPendingUndoRejections([]);
    setWaitingFirebaseUser(null);
    setOwnJoinRequest(null);
    setAdminJoinRequests([]);
    setIsJoinRequestsModalOpen(false);
    setIsAdminToolsOpen(false);
    setIsDevVaultUnlocked(false);
    setIsMcpModalOpen(false);
    setIsAdminMcpOpen(false);
    setIsAdminDevSettingsOpen(false);
    setIsProfileModalOpen(false);
    setIsCommandPaletteOpen(false);
    setNewSystemAccessTarget(null);
    setJoinRequestsReturnTo(null);
    setArchiveReturnToTools(false);
    setAuthUser(null);
    setShowShortcutBanner(true);
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(SHORTCUT_BANNER_STORAGE_KEY);
    } catch {}
    if (syncService.getCurrentFirebaseUser()) {
      syncService.signOutFirebase().catch(() => {});
    }
  };

  // Live 1-second tick for any active 10-second Undo rejection timers
  useEffect(() => {
    if (pendingUndoRejections.length === 0) return;
    const intervalId = window.setInterval(() => {
      const now = Date.now();
      setPendingUndoRejections((prev) =>
        prev.map((item) => ({
          ...item,
          secondsLeft: Math.max(0, Math.ceil((item.expiresAt - now) / 1000))
        }))
      );
    }, 300);
    return () => window.clearInterval(intervalId);
  }, [pendingUndoRejections.length]);

  useEffect(() => {
    return () => {
      Object.values(undoRejectionTimersRef.current).forEach((timerId) =>
        window.clearTimeout(timerId)
      );
      undoRejectionTimersRef.current = {};
    };
  }, []);

  const handleApproveJoinRequest = async (
    req: JoinRequest,
    role: 'qa' | 'dev',
    allowedSystems?: string[],
    isTeamLead: boolean = false
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await syncService.approveJoinRequest(req, role, allowedSystems, isTeamLead);
    if (!res.ok) return res;

    // Automatically add/update approved member inside workspace teamMembers without EVER overwriting another user's UID!
    const cleanName = req.fullName.trim();
    const scopedSystems =
      Array.isArray(allowedSystems) && allowedSystems.length > 0 ? allowedSystems : undefined;
    const existingIdx = teamMembers.findIndex(
      (m) =>
        (m.uid && m.uid === req.uid) ||
        (!m.uid && m.fullName.trim().toLowerCase() === cleanName.toLowerCase())
    );
    let nextMembers: TeamMember[];
    if (existingIdx >= 0) {
      nextMembers = teamMembers.map((m, idx) =>
        idx === existingIdx
          ? {
              ...m,
              fullName: cleanName,
              role,
              isTeamLead: isTeamLead ? true : undefined,
              uid: req.uid,
              allowedSystems: scopedSystems
            }
          : m
      );
    } else {
      nextMembers = [
        ...teamMembers,
        {
          id: `tm-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
          fullName: cleanName,
          role,
          ...(isTeamLead ? { isTeamLead: true } : {}),
          uid: req.uid,
          allowedSystems: scopedSystems
        }
      ];
    }
    handleSaveTeamMembers(nextMembers);
    const roleHe = getRoleDisplayLabel(role, isTeamLead);
    setLiveToast(`✅ ${cleanName} אושר/ה בהצלחה כ-${roleHe}!`);
    setTimeout(() => setLiveToast(null), 4500);
    return { ok: true };
  };

  // Protection #3: Hold rejection for 10 seconds locally before committing to Firebase so accidental clicks can be undone cleanly!
  const handleQueueRejectJoinRequest = (req: JoinRequest, reason: string) => {
    if (undoRejectionTimersRef.current[req.uid]) {
      window.clearTimeout(undoRejectionTimersRef.current[req.uid]);
    }
    const UNDO_WINDOW_MS = 10_000;
    const expiresAt = Date.now() + UNDO_WINDOW_MS;
    setPendingUndoRejections((prev) => [
      ...prev.filter((item) => item.request.uid !== req.uid),
      { request: req, reason, expiresAt, secondsLeft: 10 }
    ]);

    const timerId = window.setTimeout(async () => {
      delete undoRejectionTimersRef.current[req.uid];
      setPendingUndoRejections((prev) => prev.filter((item) => item.request.uid !== req.uid));
      const res = await syncService.rejectJoinRequest(req, reason);
      if (res.ok) {
        setLiveToast(
          res.nextStatus === 'blocked'
            ? `🚫 החשבון של ${req.fullName} נחסם לאחר 3 דחיות.`
            : `❌ הבקשה של ${req.fullName} נדחתה (ניסיון ${res.nextRejectCount}/3).`
        );
      } else {
        setLiveToast(res.error || `שגיאה בדחיית הבקשה של ${req.fullName}`);
      }
      setTimeout(() => setLiveToast(null), 5000);
    }, UNDO_WINDOW_MS);

    undoRejectionTimersRef.current[req.uid] = timerId;
  };

  const handleUndoRejectJoinRequest = (uid: string) => {
    const timerId = undoRejectionTimersRef.current[uid];
    if (timerId) {
      window.clearTimeout(timerId);
      delete undoRejectionTimersRef.current[uid];
    }
    const found = pendingUndoRejections.find((item) => item.request.uid === uid);
    setPendingUndoRejections((prev) => prev.filter((item) => item.request.uid !== uid));
    setLiveToast(
      found
        ? `↩️ הדחייה של ${found.request.fullName} בוטלה — הבקשה חזרה לממתינות!`
        : '↩️ הדחייה בוטלה בהצלחה!'
    );
    setTimeout(() => setLiveToast(null), 4000);
  };

  const pendingJoinRequests = useMemo(
    () => adminJoinRequests.filter((r) => r.status === 'pending'),
    [adminJoinRequests]
  );
  const pendingJoinRequestsCount = pendingJoinRequests.length;

  const updateNotifPref = (patch: Partial<NotificationPreferences>) => {
    setNotifPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveNotificationPreferences(next);
      return next;
    });
  };

  const handleInstallAndNotify = async () => {
    if (!notificationsEnabled) {
      const granted = await requestAppNotificationPermission();
      setNotificationsEnabled(granted);
      if (granted) {
        updateNotifPref({ enabled: true });
      }
    }
    setIsInstallModalOpen(true);
  };

  const handleSelectSystem = useCallback((sys: string) => {
    setActiveSystem(sys);
    if (sys === 'HOME' || sys === 'ALL') {
      setIsChatDrawerOpen(false);
    } else if (sys) {
      touchRecentSystem(sys);
    }
    setSearchQuery('');
    setPlatformFilter('ALL');
    setStatusFilter('ALL');
    setQuickPreset('ALL');
    try {
      if (sys && sys !== 'HOME' && sys !== 'ALL') {
        sessionStorage.setItem(LAST_ACTIVE_SYSTEM_KEY, sys);
      } else {
        sessionStorage.setItem(LAST_ACTIVE_SYSTEM_KEY, 'HOME');
      }
    } catch {}
  }, [touchRecentSystem]);

  const handleAddSystem = (rawNewSys: string) => {
    if (!isAdmin) return;
    const newSys = rawNewSys.trim();
    if (!newSys) return;
    if (systems.includes(newSys)) {
      handleSelectSystem(newSys);
      return;
    }
    const nextArchived = archivedSystems.filter((s) => s !== newSys);
    const nextDeletedSystems = (syncService.getState().deletedSystemIds || []).filter(
      (s) => s !== newSys
    );
    const nextSystems = [...systems, newSys];
    setSystems(nextSystems);
    setArchivedSystems(nextArchived);
    handleSelectSystem(newSys);
    syncService.pushStateToCloud(
      {
        systems: nextSystems,
        archivedSystems: nextArchived,
        deletedSystemIds: nextDeletedSystems,
        issues
      },
      `הוספת מערכת חדשה: ${newSys}`,
      currentUserName
    );
    setNewSystemAccessTarget(newSys);
  };

  const handleGrantNewSystemAccess = (selectedMemberIds: string[]) => {
    if (!isAdmin || !newSystemAccessTarget) return;
    const targetSys = newSystemAccessTarget;
    const { updatedMembers, grantedCount } = grantNewSystemAccessToMembers(
      teamMembers,
      targetSys,
      selectedMemberIds
    );
    if (grantedCount > 0) {
      handleSaveTeamMembers(updatedMembers);
      setLiveToast(`✅ הוענקה גישה למערכת "${targetSys}" עבור ${grantedCount} חברי צוות!`);
      setTimeout(() => setLiveToast(null), 4000);
    }
    setNewSystemAccessTarget(null);
  };

  const handleRenameSystem = (oldName: string, newName: string) => {
    const cleanNewName = newName.trim();
    if (!cleanNewName || cleanNewName === oldName) return;

    if (systems.includes(cleanNewName) || archivedSystems.includes(cleanNewName)) {
      setLiveToast('כבר קיימת מערכת בשם זה במערכת או בארכיון.');
      setTimeout(() => setLiveToast(null), 3000);
      return;
    }

    const nextSystems = systems.map((s) => (s === oldName ? cleanNewName : s));
    setSystems(nextSystems);
    setRecentSystemsMap((prev) => renameRecentSystem(prev, oldName, cleanNewName));

    const nextIssues = issues.map((i) =>
      i.system === oldName
        ? {
            ...i,
            system: cleanNewName,
            auditLog: [
              ...(i.auditLog || []),
              {
                id: `aud-${Date.now()}`,
                actor: formattedUserDisplay,
                action: `שם המערכת עודכן מ-"${oldName}" ל-"${cleanNewName}"`,
                timestamp: Date.now()
              }
            ],
            updatedAt: Date.now()
          }
        : i
    );
    setIssues(nextIssues);

    if (activeSystem === oldName) {
      setActiveSystem(cleanNewName);
    }

    const prevState = syncService.getState();
    const nextDeletedSystems = Array.from(
      new Set([...(prevState.deletedSystemIds || []), oldName])
    );

    // Update team members' allowedSystems to replace oldName with cleanNewName
    const updatedTeamMembers = teamMembers.map((m) => {
      if (m.allowedSystems && m.allowedSystems.includes(oldName)) {
        return {
          ...m,
          allowedSystems: m.allowedSystems.map((s) => (s === oldName ? cleanNewName : s))
        };
      }
      return m;
    });
    setTeamMembers(updatedTeamMembers);
    saveStoredTeamMembers(updatedTeamMembers);
    syncService.renameSystemChats(oldName, cleanNewName);

    syncService.pushStateToCloud(
      {
        systems: nextSystems,
        archivedSystems,
        deletedSystemIds: nextDeletedSystems,
        issues: nextIssues,
        teamMembers: updatedTeamMembers
      },
      `שינוי שם מערכת מ-"${oldName}" ל-"${cleanNewName}"`,
      currentUserName
    );

    setLiveToast(`שם המערכת עודכן ל-"${cleanNewName}" בהצלחה!`);
    setTimeout(() => setLiveToast(null), 3500);
  };

  const handleArchiveSystem = (sysToArchive: string) => {
    if (!isAdmin || systems.length <= 1) return;
    const nextSystems = systems.filter((s) => s !== sysToArchive);
    const nextArchived = archivedSystems.includes(sysToArchive)
      ? archivedSystems
      : [...archivedSystems, sysToArchive];
    setSystems(nextSystems);
    setArchivedSystems(nextArchived);
    if (activeSystem === sysToArchive) {
      handleSelectSystem('HOME');
    }
    setSystemToRemove(null);
    syncService.pushStateToCloud(
      { systems: nextSystems, archivedSystems: nextArchived, issues },
      `העברת מערכת לארכיון: ${sysToArchive}`,
      currentUserName
    );
  };

  const handleRestoreSystemFromArchive = (sysToRestore: string) => {
    if (!isAdmin) return;
    const nextArchived = archivedSystems.filter((s) => s !== sysToRestore);
    const nextSystems = systems.includes(sysToRestore)
      ? systems
      : [...systems, sysToRestore];
    setSystems(nextSystems);
    setArchivedSystems(nextArchived);
    handleSelectSystem(sysToRestore);
    syncService.pushStateToCloud(
      { systems: nextSystems, archivedSystems: nextArchived, issues },
      `שחזור מערכת מהארכיון: ${sysToRestore}`,
      currentUserName
    );
  };

  const handlePermanentDeleteSystem = (sysToDelete: string) => {
    if (!isAdmin) return;
    const isFromActive = systems.includes(sysToDelete);
    if (isFromActive && systems.length <= 1) return;

    const nextSystems = systems.filter((s) => s !== sysToDelete);
    const nextArchived = archivedSystems.filter((s) => s !== sysToDelete);
    const removedIssueIds = issues
      .filter((i) => i.system === sysToDelete)
      .map((i) => i.id);
    const nextIssues = issues.filter((i) => i.system !== sysToDelete);

    const prevState = syncService.getState();
    const nextDeletedIssues = Array.from(
      new Set([...(prevState.deletedIssueIds || []), ...removedIssueIds])
    );
    const nextDeletedSystems = Array.from(
      new Set([...(prevState.deletedSystemIds || []), sysToDelete])
    );

    // Clean deleted system from all team members' allowedSystems
    const updatedTeamMembers = teamMembers.map((m) => {
      if (m.allowedSystems && m.allowedSystems.includes(sysToDelete)) {
        const filtered = m.allowedSystems.filter((s) => s !== sysToDelete);
        return {
          ...m,
          allowedSystems: filtered.length > 0 ? filtered : undefined
        };
      }
      return m;
    });
    setTeamMembers(updatedTeamMembers);
    saveStoredTeamMembers(updatedTeamMembers);

    setSystems(nextSystems);
    setArchivedSystems(nextArchived);
    setIssues(nextIssues);
    if (activeSystem === sysToDelete) {
      handleSelectSystem('HOME');
    }
    setSystemToRemove(null);
    syncService.recordAuditEvent(`מחיקת מערכת לצמיתות: ${sysToDelete}`, 'system', sysToDelete);
    syncService.pushStateToCloud(
      {
        systems: nextSystems,
        archivedSystems: nextArchived,
        deletedIssueIds: nextDeletedIssues,
        deletedSystemIds: nextDeletedSystems,
        issues: nextIssues,
        teamMembers: updatedTeamMembers
      },
      `מחיקת מערכת לצמיתות: ${sysToDelete}`,
      currentUserName
    );
  };

  // If user has allowedSystems defined, restrict systems (applies to both Dev and QA)
  const userAllowedSystems = useMemo(() => {
    if (!authUser || authUser.isAdmin) {
      return null; // No restrictions for Admin
    }
    const rawAllowed = currentMember?.allowedSystems || authUser.allowedSystems;
    if (Array.isArray(rawAllowed) && rawAllowed.length > 0) {
      // Filter by systems that actually exist in the current workspace
      const valid = rawAllowed.filter((s) => systems.includes(s));
      return valid.length > 0 ? valid : null;
    }
    return null; // fallback: all systems
  }, [authUser, currentMember, systems]);

  const visibleSystems = useMemo(() => {
    const allowed = !userAllowedSystems
      ? systems
      : systems.filter((s) => userAllowedSystems.includes(s));
    return sortSystemsByRecency(allowed, recentSystemsMap);
  }, [systems, userAllowedSystems, recentSystemsMap]);

  // Strict defense-in-depth scope for Progress Report (active authorized systems & issues ONLY — never leaks unauthorized or archived systems!)
  const scopedReportData = useMemo(
    () =>
      computeScopedReportData({
        allSystems: systems,
        archivedSystems,
        allIssues: issues,
        isAdmin,
        userAllowedSystems
      }),
    [systems, archivedSystems, issues, isAdmin, userAllowedSystems]
  );

  useEffect(() => {
    allowedSystemsRef.current = userAllowedSystems;
  }, [userAllowedSystems]);

  // Compute unread chat count per visible system
  const unreadChatBySystem = useMemo(() => {
    const map: Record<string, number> = {};
    for (const sys of visibleSystems) {
      map[sys] = getUnreadCountForSystem(
        chatsBySystem[sys] || [],
        chatReadTimestamps[sys] || 0,
        currentUserName
      );
    }
    return map;
  }, [visibleSystems, chatsBySystem, chatReadTimestamps, currentUserName]);

  const handleOpenSystemChat = useCallback(
    (targetSys?: string) => {
      const sys = targetSys && targetSys !== 'HOME' && targetSys !== 'ALL' ? targetSys : activeSystem;
      if (!sys || sys === 'HOME' || sys === 'ALL') return;
      if (targetSys && targetSys !== activeSystem) {
        handleSelectSystem(targetSys);
      } else {
        touchRecentSystem(sys);
      }
      setChatInitialLastReadAt(chatReadTimestamps[sys] || 0);
      setChatReadTimestamps(saveLastChatReadTime(sys, Date.now()));
      setIsChatDrawerOpen(true);
    },
    [activeSystem, chatReadTimestamps, handleSelectSystem, touchRecentSystem]
  );

  const handleDiscussIssueInChat = useCallback(
    (issue: StdIssue) => {
      if (!issue?.system) return;
      handleOpenSystemChat(issue.system);
      setChatDraftSeed({
        tag: `#${issue.testCaseId}`,
        nonce: Date.now()
      });
    },
    [handleOpenSystemChat]
  );

  const handleToggleMuteChatSystem = useCallback(
    (sys: string) => {
      const currentMuted = notifPrefs.mutedChatSystems || [];
      const exists = currentMuted.includes(sys);
      const nextMuted = exists
        ? currentMuted.filter((s) => s !== sys)
        : [...currentMuted, sys];
      updateNotifPref({ mutedChatSystems: nextMuted });
    },
    [notifPrefs.mutedChatSystems]
  );

  const handleJumpToIssueFromChat = useCallback(
    (testCaseId: string) => {
      const targetId = testCaseId.trim().toLowerCase();
      const found = issues.find(
        (i) => i.system === activeSystem && i.testCaseId.trim().toLowerCase() === targetId
      );
      if (!found) {
        setLiveToast(`תסריט #${testCaseId} לא נמצא במערכת ${activeSystem}`);
        setTimeout(() => setLiveToast(null), 3000);
        return;
      }
      setSearchQuery('');
      setPlatformFilter('ALL');
      setStatusFilter('ALL');
      setQuickPreset('ALL');
      setHighlightedIssueId(found.id);
      setTimeout(() => setHighlightedIssueId(null), 4500);
      if (typeof window !== 'undefined' && window.innerWidth < 640) {
        setIsChatDrawerOpen(false);
      }
      setTimeout(() => {
        const el = document.getElementById(`issue-item-${found.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    },
    [issues, activeSystem]
  );

  // Automatically adjust activeSystem when userAllowedSystems is restricted (always allowing HOME)
  useEffect(() => {
    if (userAllowedSystems && userAllowedSystems.length > 0) {
      if (activeSystem !== 'HOME' && !userAllowedSystems.includes(activeSystem)) {
        handleSelectSystem('HOME');
      }
    }
  }, [userAllowedSystems, activeSystem, handleSelectSystem]);

  // Fallback to HOME if active system is not valid in workspace
  useEffect(() => {
    if (activeSystem && activeSystem !== 'HOME' && activeSystem !== 'ALL') {
      if (
        visibleSystems.length > 0 &&
        !visibleSystems.includes(activeSystem) &&
        !archivedSystems.includes(activeSystem)
      ) {
        handleSelectSystem('HOME');
      }
    }
  }, [visibleSystems, archivedSystems, activeSystem, handleSelectSystem]);

  // Issues belonging to the currently selected system tab (respecting developer allowed systems & archived systems)
  const systemIssues = useMemo(() => {
    let baseIssues = issues;
    if (userAllowedSystems) {
      baseIssues = baseIssues.filter((i) => userAllowedSystems.includes(i.system));
    }
    if (activeSystem === 'ALL' || activeSystem === 'HOME' || !activeSystem) {
      return baseIssues.filter((i) => !archivedSystems.includes(i.system));
    }
    return baseIssues.filter((i) => i.system === activeSystem);
  }, [issues, activeSystem, archivedSystems, userAllowedSystems]);

  // Next Test Case ID per system starting from 1 in ascending order (natural numeric extraction)
  const getNextTestCaseIdForSystem = useCallback(
    (targetSystem: string, currentIssues: StdIssue[] = issues) => {
      const nums = currentIssues
        .filter((i) => i.system === targetSystem)
        .map((i) => {
          const raw = (i.testCaseId || '').trim();
          const match = raw.match(/\d+/);
          return match ? parseInt(match[0], 10) : NaN;
        })
        .filter((n) => !isNaN(n) && n > 0);
      if (nums.length === 0) return '1';
      return String(Math.max(...nums) + 1);
    },
    [issues]
  );

  // Issues matching active non-status filters (used both for table and for ExportExcelModal scope)
  const issuesMatchingNonStatusFilters = useMemo(() => {
    return systemIssues
      .filter((issue) => {
        // Quick Presets
        if (quickPreset === 'MY_ISSUES') {
          const authorMatch = issue.createdBy.toLowerCase().includes(currentUserName.toLowerCase());
          const commentMatch = (issue.comments || []).some((c) =>
            c.author.toLowerCase().includes(currentUserName.toLowerCase())
          );
          if (!authorMatch && !commentMatch) return false;
        }
        if (quickPreset === 'CRITICAL') {
          const isCritical = issue.severity === 'קריטית';
          const isUnresolved = issue.status !== 'נבדק תקין' && issue.status !== 'חסום לבדיקה';
          if (!isCritical || !isUnresolved) return false;
        }

        if (platformFilter !== 'ALL' && issue.platform !== platformFilter) {
          return false;
        }
        if (searchQuery.trim()) {
          const q = searchQuery.trim().toLowerCase();
          const inSubject = issue.subject.toLowerCase().includes(q);
          const inDesc = issue.description.toLowerCase().includes(q);
          const inId = issue.testCaseId.toLowerCase().includes(q);
          const inAuthor = issue.createdBy.toLowerCase().includes(q);
          const inComments = issue.comments.some(
            (c) => c.text.toLowerCase().includes(q) || c.author.toLowerCase().includes(q)
          );
          if (!inSubject && !inDesc && !inId && !inAuthor && !inComments) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }, [systemIssues, quickPreset, currentUserName, platformFilter, searchQuery]);

  // Filtered Issues
  const filteredIssues = useMemo(() => {
    if (statusFilter === 'ALL') return issuesMatchingNonStatusFilters;
    return issuesMatchingNonStatusFilters.filter((issue) => issue.status === statusFilter);
  }, [issuesMatchingNonStatusFilters, statusFilter]);

  // Quick Preset Counts
  const myIssuesCount = useMemo(() => {
    if (!currentUserName) return 0;
    const lowerName = currentUserName.toLowerCase();
    return systemIssues.filter((issue) => {
      const authorMatch = issue.createdBy.toLowerCase().includes(lowerName);
      const commentMatch = (issue.comments || []).some((c) =>
        c.author.toLowerCase().includes(lowerName)
      );
      return authorMatch || commentMatch;
    }).length;
  }, [systemIssues, currentUserName]);

  const criticalIssuesCount = useMemo(() => {
    return systemIssues.filter(
      (issue) =>
        issue.severity === 'קריטית' &&
        issue.status !== 'נבדק תקין' &&
        issue.status !== 'חסום לבדיקה'
    ).length;
  }, [systemIssues]);

  // CRUD Handlers with Instant Live Cloud Sync
  const handleSaveIssue = (formData: {
    system: string;
    testCaseId: string;
    platform: StdPlatform;
    severity: StdSeverity;
    subject: string;
    description: string;
    status: StdStatus;
    screenshots: string[];
    initialComment?: string;
  }) => {
    if (!canCreateOrEdit) return;
    if (formData.system) touchRecentSystem(formData.system);

    const isEditingExisting =
      editingIssue && editingIssue.id !== '__NEW_FROM_PASTE__';

    // Assign next sequential ID per system starting from 1 (or keep existing ID if editing)
    let finalTestCaseId = formData.testCaseId.trim();
    if (!isEditingExisting || !finalTestCaseId) {
      finalTestCaseId = getNextTestCaseIdForSystem(formData.system);
    }

    if (isEditingExisting) {
      const isStillInState = issues.some((item) => item.id === editingIssue.id);
      const isMarkedDeleted = (syncService.getState().deletedIssueIds || []).includes(editingIssue.id);

      if (!isStillInState || isMarkedDeleted) {
        alert('תקלה זו נמחקה מהמערכת על ידי משתמש אחר, ולכן השינויים לא נשמרו.');
        setIsIssueModalOpen(false);
        setEditingIssue(null);
        return;
      }

      const auditEntry: StdAuditEntry = {
        id: `aud-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        actor: formattedUserDisplay,
        action:
          editingIssue.status !== formData.status
            ? `ערך תקלה והעביר סטטוס מ-"${editingIssue.status}" ל-"${formData.status}"`
            : 'ערך פרטי תקלה / צילום מסך',
        timestamp: Date.now()
      };

      const nextIssues = issues.map((item) =>
        item.id === editingIssue.id
          ? {
              ...item,
              system: formData.system,
              testCaseId: finalTestCaseId,
              platform: formData.platform,
              severity: formData.severity,
              subject: formData.subject,
              description: formData.description,
              status: formData.status,
              screenshots: formData.screenshots,
              auditLog: [...(item.auditLog || []), auditEntry],
              updatedAt: Date.now()
            }
          : item
      );
      syncService.pushStateToCloud(
        { systems, archivedSystems, issues: nextIssues },
        `עריכת תסריט #${finalTestCaseId} (${formData.system})`,
        currentUserName
      );
    } else {
      const comments: StdComment[] = [];
      if (formData.initialComment) {
        comments.push({
          id: `c-${Date.now()}`,
          author: formattedUserDisplay,
          role: currentUserRole,
          ...(currentUserIsTeamLead ? { isTeamLead: true } : {}),
          text: formData.initialComment,
          createdAt: Date.now()
        });
      }

      const newIssue: StdIssue = {
        id: `std-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        system: formData.system,
        testCaseId: finalTestCaseId,
        platform: formData.platform,
        severity: formData.severity,
        subject: formData.subject,
        description: formData.description,
        status: formData.status,
        screenshots: formData.screenshots,
        comments,
        auditLog: [
          {
            id: `aud-${Date.now()}`,
            actor: formattedUserDisplay,
            action: `פתח תקלה חדשה בסטטוס "${formData.status}" (חומרה: ${formData.severity})`,
            timestamp: Date.now()
          }
        ],
        createdBy: formattedUserDisplay,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };

      const nextIssues = [newIssue, ...issues];
      if (activeSystem !== 'ALL' && activeSystem !== formData.system) {
        setActiveSystem(formData.system);
      }
      setHighlightedIssueId(newIssue.id);
      setTimeout(() => setHighlightedIssueId(null), 2500);

      syncService.pushStateToCloud(
        { systems, archivedSystems, issues: nextIssues },
        `תקלה חדשה בתסריט #${finalTestCaseId} (${formData.system})`,
        currentUserName
      );
    }

    setIsIssueModalOpen(false);
    setEditingIssue(null);
  };

  const handleImportIssues = (imported: StdIssue[], allowCreatingSystems = false) => {
    if (!canCreateOrEdit || imported.length === 0) return;

    const liveState = syncService.getState();
    const baseSystems = liveState.systems?.length ? liveState.systems : systems;
    const baseIssues = liveState.issues?.length ? liveState.issues : issues;
    const canCreateSystems = isAdmin && allowCreatingSystems;

    // Non-admin QA testers may strictly import only into their visible/permitted systems
    const scopedImported = canCreateSystems
      ? imported
      : imported.filter((item) => visibleSystems.includes(item.system));

    if (scopedImported.length === 0) {
      setLiveToast('לא נמצאו תקלות המשוייכות למערכת מורשית לייבוא.');
      setTimeout(() => setLiveToast(null), 3500);
      return;
    }

    const nextSystems = [...baseSystems];
    let nextDeletedSystems = liveState.deletedSystemIds || [];
    if (canCreateSystems) {
      nextDeletedSystems = nextDeletedSystems.filter(
        (s) => !scopedImported.some((item) => item.system === s)
      );
      for (const item of scopedImported) {
        if (item.system && !nextSystems.includes(item.system)) {
          nextSystems.push(item.system);
        }
      }
      setSystems(nextSystems);
    }

    const normalizedImported = scopedImported.map((item) => {
      const rawCreator = (item.createdBy || '').trim();
      const isGenericCreator =
        !rawCreator ||
        rawCreator === 'חבר צוות' ||
        rawCreator === 'Admin' ||
        rawCreator === 'מנהל' ||
        rawCreator === 'מנהל מנהל מערכת';
      return isGenericCreator ? { ...item, createdBy: formattedUserDisplay } : item;
    });

    const nextIssues = [...normalizedImported, ...baseIssues];
    setIssues(nextIssues);

    if (activeSystem === 'HOME' && normalizedImported[0]?.system) {
      handleSelectSystem(normalizedImported[0].system);
    }

    syncService.pushStateToCloud(
      {
        systems: nextSystems,
        archivedSystems,
        deletedSystemIds: nextDeletedSystems,
        issues: nextIssues
      },
      `ייבוא ${normalizedImported.length} תסריטים מקובץ אקסל / CSV`,
      currentUserName
    );
    setLiveToast(`✅ יובאו בהצלחה ${normalizedImported.length} תקלות מאקסל וסונכרנו לצוות!`);
    setTimeout(() => setLiveToast(null), 4000);
  };

  const handleStatusChange = (issueId: string, newStatus: StdStatus) => {
    const target = issues.find((i) => i.id === issueId);
    if (target?.system) touchRecentSystem(target.system);
    const auditEntry: StdAuditEntry = {
      id: `aud-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      actor: formattedUserDisplay,
      action: `שינה סטטוס מ-"${target?.status || ''}" ל-"${newStatus}"`,
      timestamp: Date.now()
    };

    const nextIssues = issues.map((item) =>
      item.id === issueId
        ? {
            ...item,
            status: newStatus,
            auditLog: [...(item.auditLog || []), auditEntry],
            updatedAt: Date.now()
          }
        : item
    );

    syncService.pushStateToCloud(
      { systems, archivedSystems, issues: nextIssues },
      `שינוי סטטוס תסריט #${target?.testCaseId || ''} ל-"${newStatus}"`,
      currentUserName
    );
  };

  const handleAddComment = (issueId: string, text: string, screenshot?: string) => {
    const target = issues.find((i) => i.id === issueId);
    if (target?.system) touchRecentSystem(target.system);
    const newComment: StdComment = {
      id: `c-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      author: formattedUserDisplay,
      role: currentUserRole,
      ...(currentUserIsTeamLead ? { isTeamLead: true } : {}),
      text,
      screenshot,
      createdAt: Date.now()
    };

    const nextIssues = issues.map((item) =>
      item.id === issueId
        ? {
            ...item,
            comments: [...(item.comments || []), newComment],
            updatedAt: Date.now()
          }
        : item
    );

    syncService.pushStateToCloud(
      { systems, archivedSystems, issues: nextIssues },
      `הערה חדשה בתסריט #${target?.testCaseId || ''}`,
      currentUserName
    );
  };

  // Opens confirmation modal instead of deleting immediately (Admin only!)
  const handleRequestDeleteIssue = (issueId: string) => {
    if (!isAdmin) return;
    const target = issues.find((i) => i.id === issueId);
    if (target) {
      setIssueToDelete(target);
    }
  };

  const handleConfirmDeleteIssue = () => {
    if (!issueToDelete || !isAdmin) return;
    const nextIssues = issues.filter((i) => i.id !== issueToDelete.id);
    const prevDeleted = syncService.getState().deletedIssueIds || [];
    const nextDeleted = Array.from(new Set([...prevDeleted, issueToDelete.id]));
    syncService.recordAuditEvent(
      `מחיקת תסריט #${issueToDelete.testCaseId} (${issueToDelete.system})`,
      'issue',
      issueToDelete.system
    );
    syncService.pushStateToCloud(
      { systems, archivedSystems, deletedIssueIds: nextDeleted, issues: nextIssues },
      `מחיקת תסריט #${issueToDelete.testCaseId}`,
      currentUserName
    );
    setIssueToDelete(null);
  };

  // Atomic Bulk Actions for SmartTableView (single state + cloud push + single summary Toast)
  const handleBulkStatusChange = (issueIds: string[], newStatus: StdStatus) => {
    if (!issueIds.length) return;
    const { nextIssues, changedCount, affectedSystems } = applyBulkStatusChange(
      issues,
      issueIds,
      newStatus,
      formattedUserDisplay
    );
    if (changedCount === 0) return;
    affectedSystems.forEach((sys) => touchRecentSystem(sys));
    setIssues(nextIssues);
    syncService.pushStateToCloud(
      { systems, archivedSystems, issues: nextIssues },
      `שינוי סטטוס מרובה ל-"${newStatus}" (${changedCount} תקלות)`,
      currentUserName
    );
    setLiveToast(`✅ עודכן סטטוס ל-"${newStatus}" עבור ${changedCount} תקלות`);
    setTimeout(() => setLiveToast(null), 3500);
  };

  const handleBulkSeverityChange = (issueIds: string[], newSeverity: StdSeverity) => {
    if (!canCreateOrEdit || !issueIds.length) return;
    const { nextIssues, changedCount, affectedSystems } = applyBulkSeverityChange(
      issues,
      issueIds,
      newSeverity,
      formattedUserDisplay
    );
    if (changedCount === 0) return;
    affectedSystems.forEach((sys) => touchRecentSystem(sys));
    setIssues(nextIssues);
    syncService.pushStateToCloud(
      { systems, archivedSystems, issues: nextIssues },
      `שינוי דחיפות מרובה ל-"${newSeverity}" (${changedCount} תקלות)`,
      currentUserName
    );
    setLiveToast(`✅ עודכנה דחיפות ל-"${newSeverity}" עבור ${changedCount} תקלות`);
    setTimeout(() => setLiveToast(null), 3500);
  };

  const handleBulkDeleteIssues = (issueIds: string[]) => {
    if (!isAdmin || !issueIds.length) return;
    const prevDeleted = syncService.getState().deletedIssueIds || [];
    const { nextIssues, deletedIssues, nextDeletedIssueIds } = applyBulkDeleteIssues(
      issues,
      issueIds,
      prevDeleted
    );
    if (deletedIssues.length === 0) return;
    setIssues(nextIssues);
    syncService.recordAuditEvent(
      `מחיקה מרובה של ${deletedIssues.length} תסריטים`,
      'issue',
      activeSystem !== 'HOME' ? activeSystem : undefined
    );
    syncService.pushStateToCloud(
      {
        systems,
        archivedSystems,
        deletedIssueIds: nextDeletedIssueIds,
        issues: nextIssues
      },
      `מחיקה מרובה של ${deletedIssues.length} תקלות`,
      currentUserName
    );
    setLiveToast(`🗑️ נמחקו ${deletedIssues.length} תקלות נבחרות`);
    setTimeout(() => setLiveToast(null), 3500);
  };

  // Global Ctrl+K / Cmd+K Command Palette Shortcut (works on BOTH English & Hebrew layouts via e.code === 'KeyK')
  useEffect(() => {
    if (!authUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isCommandPaletteShortcut(e)) {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authUser]);

  const handleCommandPaletteSelectIssue = useCallback(
    (issue: StdIssue) => {
      if (!issue?.system || !isSystemAuthorizedForPalette(issue.system, visibleSystems)) {
        return;
      }
      handleSelectSystem(issue.system);
      setHighlightedIssueId(issue.id);
      setTimeout(() => setHighlightedIssueId(null), 4500);
      setTimeout(() => {
        const el = document.getElementById(`issue-item-${issue.id}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 160);
    },
    [visibleSystems, handleSelectSystem]
  );

  const handleSelectIssueFromActivity = useCallback(
    (issueId: string) => {
      setIsActivityModalOpen(false);
      const isCurrentlyVisible = filteredIssues.some((iss) => iss.id === issueId);
      if (!isCurrentlyVisible) {
        setSearchQuery('');
        setPlatformFilter('ALL');
        setStatusFilter('ALL');
        setQuickPreset('ALL');
      }
      setHighlightedIssueId(issueId);
      setTimeout(() => setHighlightedIssueId(null), 4500);
      setTimeout(() => {
        const el = document.getElementById(`issue-item-${issueId}`);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 160);
    },
    [filteredIssues]
  );

  const handleCommandPaletteAction = useCallback(
    (actionId: CommandPaletteActionId) => {
      switch (actionId) {
        case 'home':
          handleSelectSystem('HOME');
          break;
        case 'new-issue':
          if (canCreateOrEdit) {
            setEditingIssue(null);
            setIsIssueModalOpen(true);
          }
          break;
        case 'open-chat':
          if (activeSystem && activeSystem !== 'HOME' && activeSystem !== 'ALL') {
            handleOpenSystemChat(activeSystem);
          }
          break;
        case 'mcp':
          setIsMcpModalOpen(true);
          break;
        case 'notifications':
          void handleInstallAndNotify();
          break;
        case 'toggle-theme':
          toggleTheme();
          break;
        case 'profile':
          setIsProfileModalOpen(true);
          break;
        case 'admin-tools':
          if (isAdmin) {
            setAdminToolsInitialView('main');
            setIsAdminToolsOpen(true);
          }
          break;
        case 'admin-team':
          if (isAdmin) setIsTeamModalOpen(true);
          break;
        case 'admin-join-requests':
          if (isAdmin) {
            setJoinRequestsReturnTo(null);
            setIsJoinRequestsModalOpen(true);
          }
          break;
        case 'admin-report':
          if (canViewProgressReport) {
            setReportOpenedFromAdminTools(false);
            setIsAdminReportOpen(true);
          }
          break;
        case 'admin-archive':
          if (isAdmin) {
            setArchiveReturnToTools(false);
            setIsArchiveModalOpen(true);
          }
          break;
        case 'admin-dev-vault':
          if (isAdmin) {
            setAdminToolsInitialView('dev');
            setIsAdminToolsOpen(true);
          }
          break;
      }
    },
    [
      activeSystem,
      canCreateOrEdit,
      canViewProgressReport,
      handleOpenSystemChat,
      handleSelectSystem,
      isAdmin,
      toggleTheme
    ]
  );

  const handleExportCsv = () => {
    setIsExportModalOpen(true);
  };

  const resetFilters = () => {
    setSearchQuery('');
    setPlatformFilter('ALL');
    setStatusFilter('ALL');
    setQuickPreset('ALL');
  };

  const showLastEventBanner =
    Boolean(syncStatus.lastEventText) &&
    !isSystemAdminAction(syncStatus.lastEventText) &&
    syncStatus.lastEventText !== dismissedLastEventText;

  // Render Interactive Notification Settings & App Installation Modal
  const renderInstallModal = () => {
    if (!isInstallModalOpen) return null;
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none"
        dir="rtl"
      >
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md p-4 sm:p-6 space-y-4 modal-card-safe overflow-y-auto modal-scroll-area animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                  notificationsEnabled && notifPrefs.enabled
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                }`}
              >
                {notificationsEnabled && notifPrefs.enabled ? (
                  <BellRing className="w-6 h-6" />
                ) : (
                  <BellOff className="w-6 h-6" />
                )}
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  הגדרות התראות ואפליקציה
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  התאם אישית אילו התראות תרצה לקבל בזמן אמת למכשיר
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsInstallModalOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Browser Permission Status Banner */}
          <div
            className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
              notificationsEnabled
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
            }`}
          >
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 shrink-0" />
              <span>
                {notificationsEnabled
                  ? 'הרשאת התראות דפדפן מאושרת ופעילה!'
                  : 'התראות טרם אושרו בדפדפן שלך'}
              </span>
            </div>
            {!notificationsEnabled ? (
              <button
                type="button"
                onClick={async () => {
                  const ok = await requestAppNotificationPermission();
                  setNotificationsEnabled(ok);
                  if (ok) updateNotifPref({ enabled: true });
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                אשר התראות
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  sendSystemNotification(
                    '🚨 בדיקת התראה - צב מן',
                    'המערכת מחוברת! כך תיראה ההתראה בזמן אמת.',
                    notifPrefs.soundEnabled
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
              >
                שלח התראת בדיקה
              </button>
            )}
          </div>

          {/* Interactive Notification Preferences Toggles */}
          <div className="space-y-2.5 bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800">
            <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200 mb-1">
              ניהול העדפות התראות:
            </div>

            {/* Master Switch */}
            <label className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 cursor-pointer hover:border-indigo-200 dark:hover:border-indigo-500/50 transition">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">קבלת התראות פעילה</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">כיבוי או הדלקה של כל ההתראות במכשיר זה</div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.enabled}
                onChange={(e) => updateNotifPref({ enabled: e.target.checked })}
                className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
              />
            </label>

            {/* New Issue Toggle */}
            <label
              className={`flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 cursor-pointer transition ${
                !notifPrefs.enabled ? 'opacity-50 pointer-events-none' : 'hover:border-indigo-200 dark:hover:border-indigo-500/50'
              }`}
            >
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">התראה על תקלה חדשה</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">קבל הודעה בכל פעם שבודק מעלה תקלה חדשה</div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.notifyOnNewIssue}
                onChange={(e) => updateNotifPref({ notifyOnNewIssue: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
              />
            </label>

            {/* Status Change Toggle */}
            <label
              className={`flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 cursor-pointer transition ${
                !notifPrefs.enabled ? 'opacity-50 pointer-events-none' : 'hover:border-indigo-200 dark:hover:border-indigo-500/50'
              }`}
            >
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">התראה על שינוי סטטוס</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">עדכון כשסטטוס משתנה (למשל: ניתן לבדוק שוב / נבדק תקין / חסום לבדיקה)</div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.notifyOnStatusChange}
                onChange={(e) => updateNotifPref({ notifyOnStatusChange: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
              />
            </label>

            {/* New Comment Toggle */}
            <label
              className={`flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 cursor-pointer transition ${
                !notifPrefs.enabled ? 'opacity-50 pointer-events-none' : 'hover:border-indigo-200 dark:hover:border-indigo-500/50'
              }`}
            >
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">התראה על הערה חדשה</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">קבל הודעה כשמפתח או בודק מוסיפים הערה לתקלה</div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.notifyOnNewComment}
                onChange={(e) => updateNotifPref({ notifyOnNewComment: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
              />
            </label>

            {/* Global Chat Notifications Toggle */}
            <label
              className={`flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 cursor-pointer transition ${
                !notifPrefs.enabled ? 'opacity-50 pointer-events-none' : 'hover:border-indigo-200 dark:hover:border-indigo-500/50'
              }`}
            >
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-indigo-500" />
                  <span>התראות צ׳אט קבוצתי</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  קבל התראה כשחבר צוות שולח הודעה בצ׳אט של מערכת
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.notifyOnChatMessages}
                onChange={(e) => updateNotifPref({ notifyOnChatMessages: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
              />
            </label>

            {/* Per-System Chat Mute Toggles */}
            {visibleSystems.length > 0 && (
              <div
                className={`p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 space-y-2 transition ${
                  !notifPrefs.enabled || !notifPrefs.notifyOnChatMessages
                    ? 'opacity-55'
                    : ''
                }`}
              >
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    השתקת הודעות צ׳אט לפי מערכת:
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    תיוג ישיר שלך (<code className="font-bold">@{currentUserName}</code>) יתריע תמיד גם במערכת מושתקת
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {visibleSystems.map((sys) => {
                    const isMuted = (notifPrefs.mutedChatSystems || []).includes(sys);
                    return (
                      <button
                        key={sys}
                        type="button"
                        onClick={() => handleToggleMuteChatSystem(sys)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          isMuted
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-300'
                        }`}
                        title={
                          isMuted
                            ? `צ׳אט ${sys} מושתק — לחץ להפעלת התראות`
                            : `התראות צ׳אט פעילות ב-${sys} — לחץ להשתקה`
                        }
                      >
                        {isMuted ? (
                          <BellOff className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                        ) : (
                          <BellRing className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        )}
                        <span className="bidi-isolate">{sys}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sound Toggle */}
            <label
              className={`flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 cursor-pointer transition ${
                !notifPrefs.enabled ? 'opacity-50 pointer-events-none' : 'hover:border-indigo-200 dark:hover:border-indigo-500/50'
              }`}
            >
              <div className="flex items-center gap-2">
                {notifPrefs.soundEnabled ? (
                  <Volume2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">צליל התראה</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">השמע צליל בעת קבלת התראה חדשה</div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.soundEnabled}
                onChange={(e) => updateNotifPref({ soundEnabled: e.target.checked })}
                className="w-4 h-4 accent-indigo-600 rounded cursor-pointer"
              />
            </label>
          </div>

          {/* Direct Install Button if supported or Guide */}
          <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 leading-relaxed">
            <div className="flex items-center justify-between gap-2">
              <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span>התקנת האפליקציה למסך הבית / מחשב:</span>
              </div>
              {deferredInstallPrompt && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      deferredInstallPrompt.prompt();
                      const choice = await deferredInstallPrompt.userChoice;
                      if (choice.outcome === 'accepted') {
                        setDeferredInstallPrompt(null);
                      }
                    } catch {
                      // ignore
                    }
                  }}
                  className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer shrink-0"
                >
                  התקן כעת
                </button>
              )}
            </div>
            <ul className="list-disc list-inside space-y-1 text-[11px]">
              <li>
                <strong>במחשב (Chrome / Edge):</strong> לחץ על סמל ההתקנה בשורת הכתובת למעלה ובחר <strong>"התקן"</strong>.
              </li>
              <li>
                <strong>באנדרואיד (Chrome):</strong> לחץ על תפריט 3 הנקודות ובחר <strong>"התקן אפליקציה"</strong>.
              </li>
              <li>
                <strong>באייפון (Safari):</strong> לחץ על כפתור השיתוף בתחתית המסך ובחר <strong>"הוסף למסך הבית"</strong>.
              </li>
            </ul>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsInstallModalOpen(false)}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              שמור וסגור
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Native-feeling Double-Back-to-Exit floating pill toast (Android & iOS root screen)
  const renderExitPromptToast = () => {
    if (!showExitPrompt) return null;
    return (
      <div
        className="fixed bottom-24 sm:bottom-8 inset-x-0 z-[100] flex justify-center px-4 pointer-events-none"
        dir="rtl"
        role="status"
        aria-live="polite"
      >
        <div className="exit-toast-in inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900/95 dark:bg-slate-800/95 text-white text-xs sm:text-sm font-bold shadow-2xl border border-slate-700/80 backdrop-blur-md">
          <ArrowRight className="w-4 h-4 text-amber-400 shrink-0" />
          <span>לחץ שוב על &quot;חזור&quot; כדי לצאת מהאפליקציה</span>
        </div>
      </div>
    );
  };

  // Wait for Firebase Auth server verification before rendering either dashboard or login (prevents any pre-auth localStorage flash)
  if (!authReady) {
    const showRecovery = authTakingLong || Boolean(syncStatus.errorMessage);
    return (
      <div
        className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors"
        dir="rtl"
      >
        <StagingBanner />
        <div className="flex-1 flex flex-col items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4 text-center max-w-xs w-full">
          <div className="w-14 h-14 rounded-2xl bg-indigo-600/15 dark:bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center shadow-lg shadow-indigo-500/10">
            <ShieldCheck className="w-7 h-7 text-indigo-600 dark:text-indigo-400 animate-pulse" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-black tracking-tight">צב מן</h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {showRecovery ? 'החיבור מתעכב — ניתן לנסות שוב או להתחבר מחדש' : 'מתחבר למערכת...'}
            </p>
          </div>
          {!showRecovery && (
            <div className="w-36 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full w-1/2 rounded-full bg-indigo-600 dark:bg-indigo-400 animate-pulse" />
            </div>
          )}
          {showRecovery && (
            <div className="w-full space-y-2 pt-2">
              {syncStatus.errorMessage && (
                <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
                  {syncStatus.errorMessage}
                </p>
              )}
              <button
                type="button"
                disabled={isRecoveringAuth}
                onClick={async () => {
                  setIsRecoveringAuth(true);
                  await syncService.resetAppCheckCacheAndReload();
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-extrabold cursor-pointer transition shadow-sm"
              >
                {isRecoveringAuth ? 'מרענן...' : 'נסה שוב'}
              </button>
              <button
                type="button"
                disabled={isRecoveringAuth}
                onClick={async () => {
                  setIsRecoveringAuth(true);
                  await syncService.forceSignOutAndResetStartup();
                  setIsRecoveringAuth(false);
                }}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition"
              >
                חזור למסך ההתחברות
              </button>
            </div>
          )}
        </div>
        </div>
      </div>
    );
  }

  // If user is authenticated in Firebase Auth but not yet approved in std_users -> Waiting Room Home Page (0 workspace data!)
  if (!authUser && waitingFirebaseUser) {
    return (
      <>
        <StagingBanner />
        <PendingApprovalScreen
          firebaseEmail={waitingFirebaseUser.email}
          joinRequest={ownJoinRequest}
          notificationsEnabled={notificationsEnabled}
          onEnableNotifications={async () => {
            const granted = await requestAppNotificationPermission();
            setNotificationsEnabled(granted);
            if (granted) {
              updateNotifPref({ enabled: true });
            } else {
              setIsInstallModalOpen(true);
            }
          }}
          onResubmitJoinRequest={(fullName) =>
            syncService.submitOrResubmitOwnJoinRequest(fullName)
          }
          onBootstrapAdminProfile={(fullName) =>
            syncService.bootstrapInitialAdminProfile(fullName)
          }
          onLogout={handleLogoutUser}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
        {renderInstallModal()}
        {renderExitPromptToast()}
      </>
    );
  }

  // If user is not logged in yet, show the Login / Self-Registration Screen!
  if (!authUser) {
    return (
      <>
        <StagingBanner />
        <LoginScreen
          onLoginSuccess={handleLoginSuccess}
          onInstallAndNotify={handleInstallAndNotify}
          notificationsEnabled={notificationsEnabled}
          onFirebaseEmailLogin={(email, password) =>
            syncService.signInWithFirebaseEmail(email, password)
          }
          onRegisterJoinRequest={(fullName, email, password) =>
            syncService.registerAndSubmitJoinRequest(fullName, email, password)
          }
          onSendPasswordReset={(email) => syncService.sendFirebasePasswordReset(email)}
          onBootstrapAdminProfile={(fullName) =>
            syncService.bootstrapInitialAdminProfile(fullName)
          }
        />
        {renderInstallModal()}
        {renderExitPromptToast()}
      </>
    );
  }

  const totalUnreadChatCount = visibleSystems.reduce(
    (sum, sys) => sum + (unreadChatBySystem[sys] || 0),
    0
  );
  const activeSystemUnreadChatCount =
    activeSystem && activeSystem !== 'HOME' ? unreadChatBySystem[activeSystem] || 0 : 0;

  return (
    <div className="min-h-screen flex flex-col tzv-app-canvas text-slate-900 dark:text-slate-100 transition-colors" dir="rtl">
      <StagingBanner />
      {/* Minimalist Single-Row Top Header (Zero horizontal scroll rows) */}
      <Navbar
        systems={visibleSystems}
        archivedSystems={archivedSystems}
        activeSystem={activeSystem}
        onSelectSystem={handleSelectSystem}
        issues={issues}
        currentUserName={currentUserName}
        isAdmin={isAdmin}
        pendingJoinRequestsCount={isAdmin ? pendingJoinRequestsCount : 0}
        isDesktopSidebarOpen={isDesktopSidebarOpen}
        isMobileSidebarOpen={isMobileSidebarOpen}
        onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenProfileModal={() => setIsProfileModalOpen(true)}
      />

      {/* Floating Real-Time Event Toast (positioned cleanly above MobileBottomNav on phones) */}
      {liveToast && (
        <div className="fixed bottom-24 md:bottom-5 left-3 right-3 sm:right-auto sm:left-5 z-[95] flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white text-xs sm:text-sm font-semibold shadow-2xl border border-blue-500/40 animate-bounce">
          <Radio className="w-4 h-4 text-emerald-400 animate-pulse shrink-0" />
          <span className="rtl-safe">{liveToast}</span>
        </div>
      )}

      {/* Protection #3: Global 10-Second Undo Rejection Bar (stays visible even after closing the modal!) */}
      {isAdmin && pendingUndoRejections.length > 0 && (
        <div className="fixed bottom-24 md:bottom-5 right-4 left-4 sm:left-auto sm:max-w-md z-55 space-y-2">
          {pendingUndoRejections.map((item) => (
            <div
              key={item.request.uid}
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-950 text-amber-50 border-2 border-amber-400 shadow-2xl animate-in fade-in slide-in-from-bottom-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Clock className="w-5 h-5 text-amber-400 animate-pulse shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black truncate">
                    דוחה את {item.request.fullName} בעוד{' '}
                    <span className="font-mono text-amber-300">{item.secondsLeft}</span> שניות...
                  </div>
                  <div className="text-[11px] text-amber-200/90">
                    ניתן לבטל לפני הביצוע
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleUndoRejectJoinRequest(item.request.uid)}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0 transition shadow"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>בטל דחייה</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Workspace Shell: Collapsible Right Sidebar / Mobile Drawer + Main Content */}
      <div className="flex flex-1 min-w-0 items-start">
        <AppSidebar
          isDesktopOpen={isDesktopSidebarOpen}
          onToggleDesktop={handleToggleDesktopSidebar}
          onExpandDesktop={handleExpandDesktopSidebar}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          systems={visibleSystems}
          archivedSystems={archivedSystems}
          activeSystem={activeSystem}
          issues={issues}
          unreadChatBySystem={unreadChatBySystem}
          onSelectSystem={handleSelectSystem}
          onAddSystem={handleAddSystem}
          onManageSystem={isAdmin ? (sys) => setSystemToManage(sys) : undefined}
          onOpenMcpModal={() => setIsMcpModalOpen(true)}
          notificationsEnabled={notificationsEnabled}
          onInstallAndNotify={handleInstallAndNotify}
          canInstallApp={Boolean(deferredInstallPrompt) || !isStandalonePwa}
          onInstallAppClick={handleTriggerSidebarInstall}
          theme={theme}
          onToggleTheme={toggleTheme}
          isAdmin={isAdmin}
          pendingJoinRequestsCount={isAdmin ? pendingJoinRequestsCount : 0}
          onOpenAdminToolsModal={() => {
            if (isAdmin) {
              setAdminToolsInitialView('main');
              setIsAdminToolsOpen(true);
            }
          }}
          onOpenTeamModal={() => {
            if (isAdmin) setIsTeamModalOpen(true);
          }}
          onOpenJoinRequestsModal={() => {
            if (isAdmin) {
              setJoinRequestsReturnTo(null);
              setIsJoinRequestsModalOpen(true);
            }
          }}
          onOpenAdminReport={() => {
            if (canViewProgressReport) {
              setReportOpenedFromAdminTools(false);
              setIsAdminReportOpen(true);
            }
          }}
          onOpenArchiveModal={() => {
            if (isAdmin) {
              setArchiveReturnToTools(false);
              setIsArchiveModalOpen(true);
            }
          }}
          onOpenDevVaultModal={() => {
            if (isAdmin) {
              setAdminToolsInitialView('dev');
              setIsAdminToolsOpen(true);
            }
          }}
          currentUserName={currentUserName}
          currentUserRole={currentUserRole}
          isTeamLead={currentUserIsTeamLead}
          syncStatus={syncStatus}
          onManualSync={() => {
            syncService.requestManualSync();
            setLiveToast('🔄 מרענן נתונים...');
            setTimeout(() => setLiveToast(null), 2500);
          }}
          onOpenProfileModal={() => setIsProfileModalOpen(true)}
          onLogoutUser={handleLogoutUser}
        />

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-3 sm:px-6 py-3.5 sm:py-5 pb-28 md:pb-8">
        {/* Clean Reconnect Banner when Live Sync is delayed or temporarily disconnected */}
        {syncDisconnectedLong && !syncStatus.connected && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-100 shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="text-xs sm:text-sm font-bold leading-snug">
                {visibleSystems.length === 0
                  ? 'טעינת המערכות והסנכרון החי מתעכבים כרגע.'
                  : 'הסנכרון החי מתעכב כרגע — הנתונים המוצגים עשויים שלא להתעדכן בזמן אמת.'}
              </span>
            </div>
            <button
              type="button"
              disabled={isManualReconnecting}
              onClick={async () => {
                setIsManualReconnecting(true);
                setLiveToast('🔄 מחדש את הסנכרון החי...');
                setTimeout(() => setLiveToast(null), 2500);
                try {
                  await syncService.requestManualSync();
                } finally {
                  setTimeout(() => setIsManualReconnecting(false), 1800);
                }
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-extrabold shadow-xs transition cursor-pointer shrink-0"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isManualReconnecting ? 'animate-spin' : ''}`} />
              <span>{isManualReconnecting ? 'מתחבר...' : 'חבר מחדש'}</span>
            </button>
          </div>
        )}
        {/* Live Admin Banner for Pending Self-Registration Join Requests */}
        {isAdmin && pendingJoinRequestsCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 px-4 py-3 rounded-2xl bg-gradient-to-l from-rose-50 via-amber-50/70 to-indigo-50 dark:from-rose-950/60 dark:via-slate-900 dark:to-indigo-950/50 border-2 border-rose-300 dark:border-rose-800 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shadow shrink-0 animate-pulse">
                <UserPlus className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black text-rose-950 dark:text-rose-100">
                  {pendingJoinRequestsCount === 1
                    ? `בקשת הצטרפות חדשה ממתינה לאישור: ${pendingJoinRequests[0].fullName}`
                    : `ממתינות ${pendingJoinRequestsCount} בקשות הצטרפות חדשות לאישור מנהל`}
                </div>
                <p className="text-[11px] text-rose-800 dark:text-rose-300 font-medium truncate">
                  {pendingJoinRequests
                    .slice(0, 3)
                    .map((r) => `${r.fullName} (${r.email})`)
                    .join(' • ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setJoinRequestsReturnTo(null);
                setIsJoinRequestsModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md shadow-rose-600/20 cursor-pointer transition shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>פתח לאישור / דחייה</span>
            </button>
          </div>
        )}
        {/* Archived System Notice Banner if Admin is viewing an archived system */}
        {isAdmin && archivedSystems.includes(activeSystem) && (
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs sm:text-sm">
            <div className="flex items-center gap-2 font-bold">
              <Archive className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                הנך צופה במערכת <span className="underline bidi-isolate">{activeSystem}</span> שנמצאת בארכיון (מוסתרת משאר הצוות).
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleRestoreSystemFromArchive(activeSystem)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>שחזר מערכת לפעילות</span>
            </button>
          </div>
        )}

        {/* Dismissible Info Banners (Shortcut Tip & Last Action - each with its own X button) */}
        {((showShortcutBanner && canCreateOrEdit) || showLastEventBanner) && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 mb-4">
            {showShortcutBanner && canCreateOrEdit && (
              <div className="flex-1 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-gradient-to-l from-indigo-50 via-white to-violet-50 dark:from-slate-900 dark:via-indigo-950/40 dark:to-slate-900 border border-indigo-100 dark:border-indigo-900/60 text-xs text-slate-600 dark:text-slate-300 shadow-2xs">
                <div className="flex items-center gap-2 min-w-0">
                  <ClipboardPaste className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span className="leading-relaxed">
                    <strong className="text-slate-900 dark:text-slate-100">קיצור דרך:</strong> צילמת מסך? לחץ{' '}
                    <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-indigo-700 dark:text-indigo-400 font-bold">
                      Ctrl + V
                    </kbd>{' '}
                    בעמוד כדי לפתוח מיד דיווח תקלה עם הצילום מוכן!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDismissShortcutBanner}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
                  title="סגור חלונית קיצור דרך"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {showLastEventBanner && (
              <div className="w-full sm:w-auto flex items-start sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 text-xs text-emerald-800 dark:text-emerald-300 font-medium shadow-2xs">
                <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                  <span className="rtl-safe leading-relaxed break-words">
                    <strong className="font-bold">פעולה אחרונה:</strong> {syncStatus.lastEventText}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedLastEventText(syncStatus.lastEventText || '')}
                  className="p-1 rounded-lg text-emerald-600/70 hover:text-emerald-900 dark:hover:text-emerald-200 hover:bg-emerald-200/50 dark:hover:bg-emerald-900/40 transition cursor-pointer shrink-0"
                  title="סגור חלונית פעולה אחרונה"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* System Selection Home Page OR System Issues Dashboard */}
        {activeSystem === 'HOME' || !activeSystem ? (
          <SystemSelectorHome
            systems={visibleSystems}
            archivedSystems={archivedSystems}
            issues={systemIssues}
            isLoadingCloud={!syncStatus.connected && visibleSystems.length === 0}
            currentUserName={currentUserName}
            userTeamTitle={userTeamTitle}
            isAdmin={isAdmin}
            canCreateOrEdit={canCreateOrEdit}
            isDesktopSidebarOpen={isDesktopSidebarOpen}
            chatUnreadBySystem={unreadChatBySystem}
            onSelectSystem={handleSelectSystem}
            onOpenSystemChat={(sys) => handleOpenSystemChat(sys)}
            onAddSystem={handleAddSystem}
            onManageSystem={isAdmin ? (sys) => setSystemToManage(sys) : undefined}
            onOpenArchiveModal={
              isAdmin
                ? () => {
                    setArchiveReturnToTools(false);
                    setIsArchiveModalOpen(true);
                  }
                : undefined
            }
            onOpenNewIssue={() => {
              setEditingIssue(null);
              setIsIssueModalOpen(true);
            }}
          />
        ) : (
          <>
            {/* Search, Filter & View Switcher Bar (Clean & high on screen — duplicate switcher bar removed!) */}
            <FilterBar
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              platformFilter={platformFilter}
              onPlatformFilterChange={setPlatformFilter}
              statusFilter={statusFilter}
              onStatusFilterChange={setStatusFilter}
              quickPreset={quickPreset}
              onQuickPresetChange={setQuickPreset}
              myIssuesCount={myIssuesCount}
              criticalIssuesCount={criticalIssuesCount}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              systemIssues={systemIssues}
              filteredCount={filteredIssues.length}
              onExportCsv={handleExportCsv}
              onResetFilters={resetFilters}
              canCreateOrEdit={canCreateOrEdit}
              onOpenNewIssue={() => {
                if (!canCreateOrEdit) return;
                setEditingIssue(null);
                setIsIssueModalOpen(true);
              }}
              onOpenSystemChat={() => handleOpenSystemChat(activeSystem)}
              unreadChatCount={activeSystemUnreadChatCount}
              isChatOpen={isChatDrawerOpen}
              hasChatTyping={(typingBySystem[activeSystem] || []).length > 0}
            />

        {/* Issues Display: Empty Systems OR Empty Filter OR Cards Grid OR Kanban Board OR Smart Table */}
        {visibleSystems.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-8 sm:p-12 text-center max-w-lg mx-auto my-10 shadow-2xs">
            <div className="w-16 h-16 rounded-3xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto mb-4 shadow-2xs">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-black text-slate-900 dark:text-slate-100 mb-2">
              {!isAdmin && currentUserRole === 'dev'
                ? 'אין לך הרשאות צפייה באף מערכת'
                : 'לא קיימות מערכות פעילות במערכת'}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mb-6 leading-relaxed">
              {!isAdmin && currentUserRole === 'dev'
                ? 'משתמש זה מוגדר כמפתח ללא מערכות משויכות. יש לפנות למנהל המערכת על מנת להגדיר עבורך מערכות לצפייה בהגדרות הצוות.'
                : 'כל המערכות הועברו לארכיון או נמחקו. באפשרות מנהל המערכת להוסיף מערכת חדשה או לשחזר מערכת מהארכיון בסרגל העליון.'}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  const name = window.prompt('הזן שם עבור מערכת חדשה:');
                  if (name && name.trim()) {
                    handleAddSystem(name.trim());
                  }
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition shadow-sm cursor-pointer"
              >
                <FolderPlus className="w-4 h-4" />
                <span>הוסף מערכת חדשה</span>
              </button>
            )}
          </div>
        ) : filteredIssues.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-12 text-center max-w-lg mx-auto my-8 shadow-2xs">
            <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto mb-4">
              <Sparkles className="w-7 h-7" />
            </div>
            <h3 className="text-lg font-extrabold text-slate-900 dark:text-slate-100 mb-1">
              לא נמצאו תקלות התואמות לסינון
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
              נסה לשנות את מילות החיפוש או לבחור מערכת אחרת.
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-bold transition cursor-pointer"
              >
                איפוס סינונים
              </button>
              {canCreateOrEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingIssue(null);
                    setIsIssueModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-500/20 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>דווח תקלה חדשה</span>
                </button>
              )}
            </div>
          </div>
        ) : viewMode === 'cards' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredIssues.map((issue) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                showSystemBadge={activeSystem === 'ALL'}
                isHighlighted={highlightedIssueId === issue.id}
                currentUserName={currentUserName}
                currentUserRole={currentUserRole}
                canEdit={canCreateOrEdit}
                canDelete={isAdmin}
                onStatusChange={handleStatusChange}
                onAddComment={handleAddComment}
                onEditIssue={(iss) => {
                  if (!canCreateOrEdit) return;
                  setEditingIssue(iss);
                  setIsIssueModalOpen(true);
                }}
                onDeleteIssue={handleRequestDeleteIssue}
                onOpenLightbox={(images, index, title) =>
                  setLightboxData({ images, index, title })
                }
                onDiscussInChat={handleDiscussIssueInChat}
              />
            ))}
          </div>
        ) : viewMode === 'kanban' ? (
          <KanbanBoard
            issues={filteredIssues}
            showSystemBadge={activeSystem === 'ALL'}
            highlightedId={highlightedIssueId}
            currentUserName={currentUserName}
            currentUserRole={currentUserRole}
            canEdit={canCreateOrEdit}
            canDelete={isAdmin}
            onStatusChange={handleStatusChange}
            onEditIssue={(iss) => {
              if (!canCreateOrEdit) return;
              setEditingIssue(iss);
              setIsIssueModalOpen(true);
            }}
            onDeleteIssue={handleRequestDeleteIssue}
            onOpenLightbox={(images, index, title) =>
              setLightboxData({ images, index, title })
            }
          />
        ) : (
          <SmartTableView
            issues={filteredIssues}
            showSystemColumn={activeSystem === 'ALL'}
            highlightedId={highlightedIssueId}
            currentUserName={currentUserName}
            currentUserRole={currentUserRole}
            teamMembers={teamMembers}
            canEdit={canCreateOrEdit}
            canDelete={isAdmin}
            onStatusChange={handleStatusChange}
            onAddComment={(id, text, screenshot) => handleAddComment(id, text, screenshot)}
            onEditIssue={(iss) => {
              if (!canCreateOrEdit) return;
              setEditingIssue(iss);
              setIsIssueModalOpen(true);
            }}
            onDeleteIssue={handleRequestDeleteIssue}
            onBulkStatusChange={handleBulkStatusChange}
            onBulkSeverityChange={canCreateOrEdit ? handleBulkSeverityChange : undefined}
            onBulkDeleteIssues={isAdmin ? handleBulkDeleteIssues : undefined}
            onOpenLightbox={(images, index, title) =>
              setLightboxData({ images, index, title })
            }
            onDiscussInChat={handleDiscussIssueInChat}
            onOpenActivityLog={() => setIsActivityModalOpen(true)}
          />
        )}
          </>
        )}
        </main>
      </div>

      {/* Smart Direction-Aware Floating Scroll-to-Top Button */}
      <ScrollToTopButton
        disabled={
          activeSystem === 'HOME' ||
          isChatDrawerOpen ||
          isMobileSidebarOpen ||
          isCommandPaletteOpen ||
          isActivityModalOpen ||
          Boolean(newSystemAccessTarget) ||
          Boolean(lightboxData)
        }
      />

      {/* Concept C Floating Pill Dock + Separate '+' FAB (Mobile phones only) */}
      <MobileBottomNav
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        systems={visibleSystems}
        activeSystem={activeSystem}
        onSelectSystem={handleSelectSystem}
        canCreateOrEdit={canCreateOrEdit}
        onOpenNewIssue={() => {
          if (!canCreateOrEdit) return;
          setEditingIssue(null);
          setIsIssueModalOpen(true);
        }}
        totalUnreadChatCount={totalUnreadChatCount}
        activeSystemUnreadChatCount={activeSystemUnreadChatCount}
        unreadChatBySystem={unreadChatBySystem}
        onOpenChat={() => {
          if (activeSystem && activeSystem !== 'HOME') {
            handleOpenSystemChat(activeSystem);
          }
        }}
        onOpenSystemChat={(sys) => handleOpenSystemChat(sys)}
        isSidebarOpen={isMobileSidebarOpen}
      />

      {/* Create / Edit Issue Modal (QA & Admin only — includes built-in Excel/CSV Import tab) */}
      {isIssueModalOpen && canCreateOrEdit && (
        <IssueFormModal
          systems={visibleSystems}
          defaultSystem={activeSystem === 'HOME' ? '' : activeSystem}
          suggestedTestCaseId={
            activeSystem && activeSystem !== 'HOME' && activeSystem !== 'ALL'
              ? getNextTestCaseIdForSystem(activeSystem)
              : ''
          }
          editingIssue={editingIssue}
          existingIssues={issues}
          currentUserDisplay={formattedUserDisplay}
          isAdmin={isAdmin}
          onImportIssues={(imported) => handleImportIssues(imported, false)}
          onSave={handleSaveIssue}
          onClose={() => {
            setIsIssueModalOpen(false);
            setEditingIssue(null);
          }}
        />
      )}

      {/* Popup Confirmation Modal Before Deleting an Issue (Admin Only) */}
      {issueToDelete && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none"
          dir="rtl"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md modal-card-safe overflow-y-auto modal-scroll-area p-4 sm:p-6 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 flex items-center justify-center text-red-600 dark:text-red-400 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  האם למחוק את התקלה?
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed rtl-safe">
                  אתה עומד למחוק את <strong>תסריט #{issueToDelete.testCaseId}</strong> (
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{issueToDelete.subject}</span>
                  ) ממערכת <strong className="bidi-isolate">{issueToDelete.system}</strong>.
                </p>
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                  פעולה זו תסיר את השורה אצל כל חברי הצוות ולא ניתן לבטלה.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIssueToDelete(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-bold transition cursor-pointer"
              >
                ביטול
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteIssue}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-red-600/20 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>כן, מחק תקלה</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin System Management Modal: Rename, Archive or Delete */}
      {(systemToManage || systemToRemove) && isAdmin && (
        <AdminSystemManageModal
          systemName={(systemToManage || systemToRemove)!}
          totalIssuesCount={
            issues.filter((i) => i.system === (systemToManage || systemToRemove)).length
          }
          openIssuesCount={
            issues.filter(
              (i) =>
                i.system === (systemToManage || systemToRemove) &&
                i.status !== 'נבדק תקין' &&
                i.status !== 'חסום לבדיקה'
            ).length
          }
          canDeleteOrArchive={systems.length > 1}
          existingSystemNames={[...systems, ...archivedSystems]}
          onRenameSystem={handleRenameSystem}
          onArchiveSystem={(sys) => handleArchiveSystem(sys)}
          onDeleteSystem={(sys) => handlePermanentDeleteSystem(sys)}
          onClose={() => {
            setSystemToManage(null);
            setSystemToRemove(null);
          }}
        />
      )}

      {/* Excel / CSV Smart Export Modal */}
      {isExportModalOpen && (
        <ExportExcelModal
          systemLabel={activeSystem === 'ALL' ? 'כלל המערכות' : activeSystem}
          includeSystemColumn={activeSystem === 'ALL' || activeSystem === 'HOME'}
          allSystemIssues={systemIssues}
          filteredScopeIssues={issuesMatchingNonStatusFilters}
          hasActiveNonStatusFilters={
            Boolean(searchQuery.trim()) || platformFilter !== 'ALL' || quickPreset !== 'ALL'
          }
          currentStatusFilter={statusFilter}
          onClose={() => setIsExportModalOpen(false)}
          onExportSuccess={({ format, exportedCount, embeddedImagesCount }) => {
            const imgNote =
              format === 'xlsx' && embeddedImagesCount && embeddedImagesCount > 0
                ? ` (${embeddedImagesCount} תמונות הוטמעו)`
                : '';
            setLiveToast(
              `✅ קובץ ${format === 'xlsx' ? 'Excel' : 'CSV'} עם ${exportedCount} תקלות הורד בהצלחה${imgNote}!`
            );
            setTimeout(() => setLiveToast(null), 4500);
          }}
        />
      )}

      {/* Admin Archive Management Modal */}
      {isArchiveModalOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs modal-backdrop-safe overflow-hidden overscroll-none"
          dir="rtl"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-xl modal-card-safe flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between gap-2 px-5 sm:px-6 py-4 bg-slate-900 text-white border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {archiveReturnToTools && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsArchiveModalOpen(false);
                      setArchiveReturnToTools(false);
                      setAdminToolsInitialView('main');
                      setIsAdminToolsOpen(true);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition cursor-pointer shrink-0"
                    title="חזור לכלי מנהל"
                  >
                    <ArrowRight className="w-4 h-4" />
                    <span>חזור</span>
                  </button>
                )}
                <Archive className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold truncate">ארכיון מערכות (סביבת מנהל)</h3>
                  <p className="text-xs text-slate-300">
                    מערכות בארכיון מוסתרות מהצוות וזמינות לצפייה או שחזור רק למנהל
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsArchiveModalOpen(false);
                  setArchiveReturnToTools(false);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-3 min-h-0 flex-1 overflow-y-auto modal-scroll-area">
              {archivedSystems.length === 0 ? (
                <div className="text-center py-8 text-slate-500 dark:text-slate-400 text-sm">
                  אין כרגע מערכות בארכיון.
                </div>
              ) : (
                archivedSystems.map((sys) => {
                  const count = issues.filter((i) => i.system === sys).length;
                  return (
                    <div
                      key={sys}
                      className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-750"
                    >
                      <div>
                        <div className="font-extrabold text-slate-900 dark:text-white text-sm bidi-isolate">
                          {sys}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {count} תקלות שמורות בארכיון
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSystem(sys);
                            setIsArchiveModalOpen(false);
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                          <span>צפה בתקלות</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRestoreSystemFromArchive(sys)}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>שחזר לפעילות</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePermanentDeleteSystem(sys)}
                          className="p-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 transition cursor-pointer"
                          title="מחק לצמיתות מהארכיון"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-end px-6 py-3 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsArchiveModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-bold cursor-pointer"
              >
                סגור
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Progress Report Modal (Admins + QA/Dev Team Leads — strictly scoped to authorized active systems only!) */}
      {isAdminReportOpen && canViewProgressReport && (
        <AdminReportModal
          systems={scopedReportData.systems}
          issues={scopedReportData.issues}
          initialSystem={
            scopedReportData.systems.includes(activeSystem) ? activeSystem : 'ALL'
          }
          onBack={
            isAdmin && reportOpenedFromAdminTools
              ? () => {
                  setIsAdminReportOpen(false);
                  setReportOpenedFromAdminTools(false);
                  setAdminToolsInitialView('main');
                  setIsAdminToolsOpen(true);
                }
              : undefined
          }
          onClose={() => {
            setIsAdminReportOpen(false);
            setReportOpenedFromAdminTools(false);
          }}
          onOpenLightbox={(images, index, title) =>
            setLightboxData({ images, index, title })
          }
        />
      )}

      {/* System Activity History Modal ("שינויים אחרונים" — scoped strictly to active authorized system issues) */}
      {isActivityModalOpen && activeSystem !== 'HOME' && (
        <SystemActivityModal
          systemName={activeSystem}
          systemIssues={systemIssues}
          teamMembers={teamMembers}
          onSelectIssue={handleSelectIssueFromActivity}
          onClose={() => setIsActivityModalOpen(false)}
        />
      )}

      {/* Admin Backup, Restore & CSV Import Modal (Developer Vault Only) */}
      {isAdminBackupOpen && isAdmin && isDevVaultUnlocked && (
        <AdminBackupModal
          systems={systems}
          archivedSystems={archivedSystems}
          issues={issues}
          activeSystem={activeSystem}
          currentUserDisplay={formattedUserDisplay}
          onRestoreBackup={(restored) => {
            const liveState = syncService.getState();
            setSystems(restored.systems);
            setArchivedSystems(restored.archivedSystems);
            setIssues(restored.issues);
            syncService.pushStateToCloud(
              {
                systems: restored.systems,
                archivedSystems: restored.archivedSystems,
                deletedIssueIds: liveState.deletedIssueIds || [],
                deletedSystemIds: liveState.deletedSystemIds || [],
                issues: restored.issues,
                replaceAll: true
              },
              `שחזור/עדכון מסד נתונים (${restored.issues.length} תקלות)`,
              currentUserName
            );
          }}
          onImportIssues={(imported) => handleImportIssues(imported, true)}
          onBack={() => {
            setIsAdminBackupOpen(false);
            setAdminToolsInitialView('dev');
            setIsAdminToolsOpen(true);
          }}
          onClose={() => setIsAdminBackupOpen(false)}
        />
      )}

      {/* Admin Team Members Management Modal (Admin Only) */}
      {isTeamModalOpen && isAdmin && (
        <AdminTeamModal
          systems={systems}
          teamMembers={teamMembers}
          pendingJoinRequestsCount={pendingJoinRequestsCount}
          onOpenJoinRequests={() => {
            setJoinRequestsReturnTo('team');
            setIsJoinRequestsModalOpen(true);
          }}
          onSaveTeamMembers={handleSaveTeamMembers}
          onBack={() => {
            setIsTeamModalOpen(false);
            setAdminToolsInitialView('main');
            setIsAdminToolsOpen(true);
          }}
          onClose={() => setIsTeamModalOpen(false)}
        />
      )}

      {/* Admin Join Requests Approval & Safe Rejection Modal (Admin Only) */}
      {isJoinRequestsModalOpen && isAdmin && (
        <AdminJoinRequestsModal
          requests={adminJoinRequests}
          systems={systems}
          activeTeamUids={teamMembers.map((m) => m.uid).filter((u): u is string => Boolean(u))}
          existingTeamNames={teamMembers.map((m) => m.fullName).filter(Boolean)}
          pendingUndoRejections={pendingUndoRejections}
          onApproveRequest={handleApproveJoinRequest}
          onQueueRejectRequest={handleQueueRejectJoinRequest}
          onUndoRejectRequest={handleUndoRejectJoinRequest}
          onUnblockRequest={(req) => syncService.unblockAndResetJoinRequest(req)}
          onDeleteRequest={(uid) => syncService.deleteJoinRequest(uid)}
          onBack={
            joinRequestsReturnTo
              ? () => {
                  const target = joinRequestsReturnTo;
                  setIsJoinRequestsModalOpen(false);
                  setJoinRequestsReturnTo(null);
                  if (target === 'team') {
                    setIsTeamModalOpen(true);
                  } else {
                    setAdminToolsInitialView('main');
                    setIsAdminToolsOpen(true);
                  }
                }
              : undefined
          }
          onClose={() => {
            setIsJoinRequestsModalOpen(false);
            setJoinRequestsReturnTo(null);
          }}
        />
      )}

      {/* Admin Central Tools Hub Modal (Admin Only + Password-Protected Developer Vault) */}
      {isAdminToolsOpen && isAdmin && (
        <AdminToolsModal
          archivedCount={archivedSystems.length}
          pendingJoinRequestsCount={pendingJoinRequestsCount}
          initialView={adminToolsInitialView}
          isDevVaultUnlocked={isDevVaultUnlocked}
          onUnlockDevVault={() => setIsDevVaultUnlocked(true)}
          onLockDevVault={() => setIsDevVaultUnlocked(false)}
          onOpenReport={() => {
            setReportOpenedFromAdminTools(true);
            setIsAdminReportOpen(true);
          }}
          onOpenBackup={() => setIsAdminBackupOpen(true)}
          onOpenTeam={() => setIsTeamModalOpen(true)}
          onOpenJoinRequests={() => {
            setJoinRequestsReturnTo('tools');
            setIsJoinRequestsModalOpen(true);
          }}
          onOpenCloud={() => setIsFirebaseModalOpen(true)}
          onOpenSecurity={() => setIsAdminSecurityOpen(true)}
          onOpenQuota={() => setIsAdminQuotaOpen(true)}
          onOpenArchive={() => {
            setArchiveReturnToTools(true);
            setIsArchiveModalOpen(true);
          }}
          onOpenMcpAdmin={() => setIsAdminMcpOpen(true)}
          onOpenDevSettings={() => setIsAdminDevSettingsOpen(true)}
          onClose={() => setIsAdminToolsOpen(false)}
        />
      )}

      {/* Personal User Profile & Activity Stats Modal (Clickable Name Badge in Navbar) */}
      {isProfileModalOpen && authUser && (
        <UserProfileModal
          fullName={currentUserName}
          email={authUser.email}
          role={currentUserRole}
          isTeamLead={currentUserIsTeamLead}
          isAdmin={isAdmin}
          visibleSystems={visibleSystems}
          isAllSystemsAccess={isAdmin || !userAllowedSystems}
          issues={issues.filter(
            (i) => !archivedSystems.includes(i.system) && visibleSystems.includes(i.system)
          )}
          onSelectIssue={(issue) => {
            setIsProfileModalOpen(false);
            handleSelectSystem(issue.system);
            setSearchQuery('');
            setPlatformFilter('ALL');
            setStatusFilter('ALL');
            setQuickPreset('ALL');
            setHighlightedIssueId(issue.id);
            setTimeout(() => setHighlightedIssueId(null), 4500);
            setTimeout(() => {
              const el = document.getElementById(`issue-item-${issue.id}`);
              el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 180);
          }}
          onClose={() => setIsProfileModalOpen(false)}
        />
      )}

      {/* Self-Service AI Agent (MCP) Connection Modal (All Approved Users: QA, Dev, Admin) */}
      {isMcpModalOpen && authUser && (
        <McpConnectModal
          currentUserName={currentUserName}
          currentUserRole={currentUserRole}
          isTeamLead={currentUserIsTeamLead}
          isAdmin={isAdmin}
          allowedSystems={userAllowedSystems || undefined}
          onOpenAdminMcpSetup={
            isAdmin
              ? () => {
                  if (isDevVaultUnlocked) {
                    setIsAdminMcpOpen(true);
                  } else {
                    setAdminToolsInitialView('dev');
                    setIsAdminToolsOpen(true);
                  }
                }
              : undefined
          }
          onClose={() => setIsMcpModalOpen(false)}
        />
      )}

      {/* Admin MCP Integration Configuration Modal (Developer Vault Only) */}
      {isAdminMcpOpen && isAdmin && isDevVaultUnlocked && (
        <AdminMcpModal
          onBack={() => {
            setIsAdminMcpOpen(false);
            setAdminToolsInitialView('dev');
            setIsAdminToolsOpen(true);
          }}
          onClose={() => setIsAdminMcpOpen(false)}
        />
      )}

      {/* Admin Developer Vault Password & Own Admin Name Settings Modal (Developer Vault Only) */}
      {isAdminDevSettingsOpen && isAdmin && isDevVaultUnlocked && (
        <AdminDevSettingsModal
          currentAdminName={currentUserName}
          currentAdminEmail={authUser?.email}
          onAdminNameUpdated={(oldName, newName) => {
            const cleanNew = newName.trim();
            const cleanOld = oldName.trim();
            let matched = false;
            const nextMembers = teamMembers.map((m) => {
              if (authUser?.uid && m.uid && m.uid === authUser.uid) {
                matched = true;
                return { ...m, fullName: cleanNew };
              }
              if (
                !matched &&
                !m.uid &&
                m.fullName.trim().toLowerCase() === cleanOld.toLowerCase()
              ) {
                matched = true;
                return {
                  ...m,
                  fullName: cleanNew,
                  ...(authUser?.uid ? { uid: authUser.uid } : {})
                };
              }
              return m;
            });
            const finalMembers = matched
              ? nextMembers
              : [
                  ...nextMembers,
                  {
                    id: `tm-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
                    fullName: cleanNew,
                    role: 'admin' as const,
                    ...(authUser?.uid ? { uid: authUser.uid } : {})
                  }
                ];
            handleSaveTeamMembers(finalMembers, { oldName: cleanOld, newName: cleanNew });
          }}
          onBack={() => {
            setIsAdminDevSettingsOpen(false);
            setAdminToolsInitialView('dev');
            setIsAdminToolsOpen(true);
          }}
          onClose={() => setIsAdminDevSettingsOpen(false)}
        />
      )}

      {/* Admin Security & Immutable Server Audit Log Modal (Developer Vault Only) */}
      {isAdminSecurityOpen && isAdmin && isDevVaultUnlocked && (
        <AdminSecurityModal
          onBack={() => {
            setIsAdminSecurityOpen(false);
            setAdminToolsInitialView('dev');
            setIsAdminToolsOpen(true);
          }}
          onClose={() => setIsAdminSecurityOpen(false)}
        />
      )}

      {/* Admin Free-Tier Platform Quota Monitor Modal (Developer Vault Only) */}
      {isAdminQuotaOpen && isAdmin && isDevVaultUnlocked && (
        <AdminQuotaModal
          onBack={() => {
            setIsAdminQuotaOpen(false);
            setAdminToolsInitialView('dev');
            setIsAdminToolsOpen(true);
          }}
          onClose={() => setIsAdminQuotaOpen(false)}
        />
      )}

      {/* Firebase Cloud Setup Wizard Modal (Developer Vault Only) */}
      {isFirebaseModalOpen && isAdmin && isDevVaultUnlocked && (
        <FirebaseSetupModal
          currentConfig={syncService.getActiveFirebaseConfig()}
          syncStatus={syncStatus}
          onSaveConfig={(cfg) => syncService.connectFirebase(cfg)}
          onBack={() => {
            setIsFirebaseModalOpen(false);
            setAdminToolsInitialView('dev');
            setIsAdminToolsOpen(true);
          }}
          onClose={() => setIsFirebaseModalOpen(false)}
        />
      )}

      {/* App Install & Notifications Modal */}
      {renderInstallModal()}

      {/* Per-System Team Group Chat Drawer */}
      {activeSystem && activeSystem !== 'HOME' && activeSystem !== 'ALL' && (
        <SystemChatDrawer
          isOpen={isChatDrawerOpen}
          system={activeSystem}
          messages={chatsBySystem[activeSystem] || []}
          systemIssues={issues.filter((i) => i.system === activeSystem)}
          teamMembers={teamMembers}
          typingUsers={typingBySystem[activeSystem] || []}
          currentUserName={currentUserName}
          currentUserRole={currentUserRole}
          isAdmin={isAdmin}
          isSystemMuted={(notifPrefs.mutedChatSystems || []).includes(activeSystem)}
          initialLastReadAt={chatInitialLastReadAt}
          draftMentionSeed={chatDraftSeed}
          onClose={() => {
            setIsChatDrawerOpen(false);
            setChatReadTimestamps(saveLastChatReadTime(activeSystem, Date.now()));
          }}
          onSendMessage={async ({ text, screenshots, mentions }) => {
            await syncService.sendChatMessage({
              system: activeSystem,
              author: currentUserName,
              authorRole: currentUserRole,
              authorIsTeamLead: currentUserIsTeamLead,
              text,
              screenshots,
              mentions
            });
            setChatReadTimestamps(saveLastChatReadTime(activeSystem, Date.now()));
          }}
          onEditMessage={async (messageId, newText, mentions) => {
            await syncService.editChatMessage(
              activeSystem,
              messageId,
              newText,
              currentUserName,
              mentions
            );
          }}
          onDeleteMessage={async (messageId) => {
            if (!isAdmin) return;
            await syncService.deleteChatMessageByAdmin(activeSystem, messageId, currentUserName);
          }}
          onToggleReaction={async (messageId, emoji) => {
            await syncService.toggleChatReaction(activeSystem, messageId, emoji, currentUserName);
          }}
          onTypingChange={(isTyping) => {
            syncService.sendTypingStatus(activeSystem, currentUserName, isTyping);
          }}
          onToggleMuteSystem={() => handleToggleMuteChatSystem(activeSystem)}
          onJumpToIssue={handleJumpToIssueFromChat}
          onOpenLightbox={(images, index, title) =>
            setLightboxData({ images, index, title })
          }
        />
      )}

      {/* Global Authorized Command Palette (Ctrl+K / Cmd+K — works on Hebrew & English keyboards) */}
      {isCommandPaletteOpen && (
        <CommandPaletteModal
          systems={visibleSystems}
          archivedSystems={archivedSystems}
          issues={issues}
          activeSystem={activeSystem}
          isAdmin={isAdmin}
          isTeamLead={currentUserIsTeamLead}
          canCreateOrEdit={canCreateOrEdit}
          userAllowedSystems={userAllowedSystems}
          hasMcp={true}
          theme={theme}
          onSelectSystem={(sys) => {
            if (isSystemAuthorizedForPalette(sys, visibleSystems)) {
              handleSelectSystem(sys);
            }
          }}
          onSelectIssue={handleCommandPaletteSelectIssue}
          onExecuteAction={handleCommandPaletteAction}
          onClose={() => setIsCommandPaletteOpen(false)}
        />
      )}

      {/* Post-Creation Quick Team Access Grant Prompt & Modal (Admin Only) */}
      {isAdmin && newSystemAccessTarget && (
        <NewSystemAccessModal
          systemName={newSystemAccessTarget}
          teamMembers={teamMembers}
          onGrantAccess={handleGrantNewSystemAccess}
          onClose={() => setNewSystemAccessTarget(null)}
        />
      )}

      {/* Fullscreen Lightbox with Zoom & Pan (Always renders above drawers & modals) */}
      {lightboxData && (
        <LightboxModal
          images={lightboxData.images}
          initialIndex={lightboxData.index}
          title={lightboxData.title}
          onClose={() => setLightboxData(null)}
        />
      )}

      {/* Root-screen Double-Back-to-Exit confirmation toast */}
      {renderExitPromptToast()}
    </div>
  );
}
export default App;
