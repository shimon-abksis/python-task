import { sanitizeMediaUrl } from '../utils/securityUtils.ts';
import {
  LEGACY_BASE64_UPLOAD_MAX_BYTES,
  MAX_VIDEO_DRIVE_BYTES,
  MEDIA_DOWNLOAD_CHUNK_BYTES,
  RESUMABLE_UPLOAD_CHUNK_BYTES,
  buildDriveGifUrl,
  buildDriveThumbnailUrl,
  buildDriveVideoPreviewUrl,
  computeByteChunkRanges,
  extractGoogleDriveFileId,
  getNormalizedFileMime,
  isAllowedResumableOrigin,
  isDataUrlGif,
  isDataUrlVideo,
  isGifFile,
  isInlineDataUrlMedia,
  isValidDriveFileId,
  isVideoFile,
  normalizeVideoDataUrl
} from '../utils/mediaUtils.ts';
import {
  loadMediaBlobFromCache,
  saveMediaBlobToCache
} from '../utils/idbStorage.ts';
import type { GoogleDriveQuotaInfo } from '../types/std';
import { IS_STAGING, envStorageKey } from '../utils/appEnv.ts';

const GDRIVE_URL_STORAGE_KEY = envStorageKey('std_qa_gdrive_webapp_url');
const GDRIVE_SECRET_STORAGE_KEY = envStorageKey('std_qa_gdrive_api_secret');

const SCRIPT_FOLDER_NAME = IS_STAGING
  ? 'צב מן (Pre-Prod) - צילומי מסך וגיבויים'
  : 'צב מן - צילומי מסך וגיבויים';
const SCRIPT_FIREBASE_API_KEY = (import.meta.env?.VITE_FIREBASE_API_KEY || '').trim();
const SCRIPT_FIREBASE_DB_URL = IS_STAGING
  ? 'https://tzavman-qa-staging-default-rtdb.europe-west1.firebasedatabase.app'
  : 'https://tzavman-qa-default-rtdb.europe-west1.firebasedatabase.app';
const SCRIPT_FIREBASE_PROJECT_LABEL = IS_STAGING ? 'tzavman-qa-staging' : 'tzavman-qa';

let firebaseIdTokenProvider: (() => Promise<string | null>) | null = null;
let firebaseAppCheckTokenProvider: (() => Promise<string | null>) | null = null;

/**
 * רושם ספק אסימון Firebase ID Token זמני לשליחה אוטומטית ל-Google Apps Script (ללא צורך בסוד קבוע בדפדפן)
 */
export function registerFirebaseIdTokenProvider(provider: (() => Promise<string | null>) | null) {
  firebaseIdTokenProvider = provider;
}

/**
 * רושם ספק אסימון Firebase App Check זמני להעברה ב-X-Firebase-AppCheck בעת אימות מול RTDB/Firestore
 */
export function registerFirebaseAppCheckTokenProvider(
  provider: (() => Promise<string | null>) | null
) {
  firebaseAppCheckTokenProvider = provider;
}

export interface GoogleDriveUploadResult {
  ok: boolean;
  fileId?: string;
  imageUrl?: string;
  mediaUrl?: string;
  thumbnailUrl?: string;
  webViewLink?: string;
  error?: string;
}

export interface GoogleDriveUploadProgress {
  percent: number;
  phase: 'uploading' | 'processing';
  loadedBytes?: number;
  totalBytes?: number;
}

export interface CloudMediaFetchProgress {
  percent: number;
  loadedBytes?: number;
  totalBytes?: number;
}

export interface GoogleDriveMediaUploadOutcome {
  ok: boolean;
  url: string;
  usedDrive: boolean;
  fileId?: string;
  thumbnailUrl?: string;
  error?: string;
}

/**
 * הקוד המוכן להדבקה ב-Google Apps Script בחשבון ה-Google Drive (5TB) של המנהל
 */
export const GOOGLE_APPS_SCRIPT_CODE = `// ============================================================================
// "צב מן" - מנוע אחסון מאובטח של צילומי מסך וגיבויים ב-Google Drive (5TB)
// אבטחה חינמית מומלצת (ללא סוד בדפדפן!): הגדר ב-Script Properties או כאן למטה:
//   FIREBASE_API_KEY  = מפתח ה-apiKey הציבורי מהפרויקט ב-Firebase
//   FIREBASE_DB_URL   = כתובת Realtime Database (למשל https://your-project-default-rtdb.firebaseio.com)
//   (או FIREBASE_PROJECT_ID אם אתה משתמש ב-Cloud Firestore)
// אם הגדרת אימות Firebase, מומלץ להשאיר את TZAVMAN_API_SECRET ריק כדי שלא יישלח סוד קבוע לדפדפן.
// ============================================================================
var MAIN_FOLDER_NAME = "${SCRIPT_FOLDER_NAME}";
var FIREBASE_API_KEY = "${SCRIPT_FIREBASE_API_KEY}";    // מפתח הפרויקט ${SCRIPT_FIREBASE_PROJECT_LABEL} (ניתן גם להגדיר ב-Script Property בשם FIREBASE_API_KEY)
var FIREBASE_DB_URL = "${SCRIPT_FIREBASE_DB_URL}"; // כתובת Realtime Database של ${SCRIPT_FIREBASE_PROJECT_LABEL}
var FIREBASE_PROJECT_ID = ""; // אופציונלי עבור Firestore בלבד (או Script Property בשם FIREBASE_PROJECT_ID)
var TZAVMAN_API_SECRET = "";  // מומלץ להשאיר ריק כאשר אימות Firebase Token פעיל למעלה

var ALLOWED_CLIENT_ORIGINS = [
  "https://tzavman-qa.web.app",
  "https://tzavman-qa-staging.web.app"
];

function isAllowedClientOrigin(origin) {
  var clean = String(origin || "").trim();
  if (!clean) return false;
  for (var i = 0; i < ALLOWED_CLIENT_ORIGINS.length; i++) {
    if (clean === ALLOWED_CLIENT_ORIGINS[i]) return true;
  }
  var localMatch = clean.match(/^http:\\/\\/(localhost|127\\.0\\.0\\.1)(?::([0-9]{1,5}))?$/);
  if (localMatch) {
    if (!localMatch[2]) return true;
    var port = Number(localMatch[2]);
    return port >= 1 && port <= 65535;
  }
  return false;
}

function isAllowedMediaMimeType(mime) {
  var clean = String(mime || "").split(";")[0].toLowerCase().trim();
  return (
    clean === "video/mp4" ||
    clean === "video/webm" ||
    clean === "video/quicktime" ||
    clean === "image/png" ||
    clean === "image/jpeg" ||
    clean === "image/jpg" ||
    clean === "image/webp" ||
    clean === "image/gif" ||
    clean === "image/bmp"
  );
}

function getExtensionForMediaMime(mime) {
  var clean = String(mime || "").split(";")[0].toLowerCase().trim();
  if (clean === "video/mp4") return "mp4";
  if (clean === "video/webm") return "webm";
  if (clean === "video/quicktime") return "mov";
  if (clean === "image/gif") return "gif";
  if (clean.indexOf("png") !== -1) return "png";
  if (clean.indexOf("jpeg") !== -1 || clean.indexOf("jpg") !== -1) return "jpg";
  return "webp";
}

function getHeaderCaseInsensitive(headersObj, targetName) {
  if (!headersObj || typeof headersObj !== "object") return "";
  var wanted = String(targetName || "").toLowerCase();
  var keys = Object.keys(headersObj);
  for (var i = 0; i < keys.length; i++) {
    if (String(keys[i]).toLowerCase() === wanted) {
      var val = headersObj[keys[i]];
      return Array.isArray(val) ? String(val[0] || "") : String(val || "");
    }
  }
  return "";
}

function isSafeDriveMediaFile(file) {
  if (!file || file.isTrashed()) return false;
  var nameLower = String(file.getName() || "").toLowerCase();
  if (nameLower === "tzavman_auto_backup.json") return false;
  var mimeLower = String(file.getMimeType() || "").toLowerCase();
  if (mimeLower.indexOf("video/") === 0 || mimeLower.indexOf("image/") === 0) {
    return mimeLower.indexOf("svg") === -1;
  }
  if (mimeLower === "application/octet-stream" && /\\.(mp4|webm|mov)$/.test(nameLower)) {
    return true;
  }
  return false;
}

function getConfigProp(propName, fallbackVal) {
  try {
    var prop = PropertiesService.getScriptProperties().getProperty(propName);
    if (prop && String(prop).trim()) return String(prop).trim();
  } catch (e) {}
  return String(fallbackVal || "").trim();
}

function getConfiguredSecret() {
  return getConfigProp("TZAVMAN_API_SECRET", TZAVMAN_API_SECRET);
}

function isFirebaseAuthConfigured() {
  var apiKey = getConfigProp("FIREBASE_API_KEY", FIREBASE_API_KEY);
  var dbUrl = getConfigProp("FIREBASE_DB_URL", FIREBASE_DB_URL);
  var projId = getConfigProp("FIREBASE_PROJECT_ID", FIREBASE_PROJECT_ID);
  return Boolean(apiKey && (dbUrl || projId));
}

function isSecretValid(providedSecret) {
  var expected = getConfiguredSecret();
  if (!expected) return true;
  var supplied = String(providedSecret || "").trim();
  if (expected.length !== supplied.length) return false;
  var diff = 0;
  for (var i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ supplied.charCodeAt(i);
  }
  return diff === 0;
}

function parseFirestoreDocFields(docJson) {
  if (!docJson || !docJson.fields) return null;
  var f = docJson.fields;
  var allowedSystems = [];
  if (f.allowedSystems && f.allowedSystems.arrayValue && f.allowedSystems.arrayValue.values) {
    var vals = f.allowedSystems.arrayValue.values;
    for (var i = 0; i < vals.length; i++) {
      if (vals[i] && vals[i].stringValue) allowedSystems.push(vals[i].stringValue);
    }
  }
  return {
    role: f.role && f.role.stringValue ? f.role.stringValue : "",
    allSystems: Boolean(f.allSystems && f.allSystems.booleanValue === true),
    allowedSystems: allowedSystems
  };
}

function verifyFirebaseUserForAction(idToken, action, targetSystem, appCheckToken) {
  var token = String(idToken || "").trim();
  if (!token) {
    return { ok: false, error: "Unauthorized: Missing Firebase ID token" };
  }
  var cleanAppCheck = String(appCheckToken || "").trim();

  var apiKey = getConfigProp("FIREBASE_API_KEY", FIREBASE_API_KEY);
  var dbUrl = getConfigProp("FIREBASE_DB_URL", FIREBASE_DB_URL);
  var projId = getConfigProp("FIREBASE_PROJECT_ID", FIREBASE_PROJECT_ID);

  // 1. אימות חתימה ותוקף ה-Token מול Google Identity Toolkit
  var lookupRes = UrlFetchApp.fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + encodeURIComponent(apiKey),
    {
      method: "post",
      contentType: "application/json",
      payload: JSON.stringify({ idToken: token }),
      muteHttpExceptions: true
    }
  );
  if (lookupRes.getResponseCode() !== 200) {
    return { ok: false, error: "Unauthorized: Invalid or expired Firebase token" };
  }
  var lookupData = JSON.parse(lookupRes.getContentText() || "{}");
  var userObj = lookupData && lookupData.users && lookupData.users[0];
  if (!userObj || !userObj.localId || userObj.disabled === true) {
    return { ok: false, error: "Unauthorized: Firebase user inactive" };
  }
  var uid = String(userObj.localId);

  // 2. אימות פרופיל והרשאות המשתמש ב-std_users/{uid} (כולל X-Firebase-AppCheck אם פעיל)
  var profile = null;
  if (dbUrl) {
    var cleanDb = dbUrl.replace(/\\/+$/, "");
    var rtdbOpts = { muteHttpExceptions: true };
    if (cleanAppCheck) {
      rtdbOpts.headers = { "X-Firebase-AppCheck": cleanAppCheck };
    }
    var rtdbRes = UrlFetchApp.fetch(
      cleanDb + "/std_users/" + encodeURIComponent(uid) + ".json?auth=" + encodeURIComponent(token),
      rtdbOpts
    );
    if (rtdbRes.getResponseCode() === 200) {
      profile = JSON.parse(rtdbRes.getContentText() || "null");
    }
  } else if (projId) {
    var fsHeaders = { Authorization: "Bearer " + token };
    if (cleanAppCheck) {
      fsHeaders["X-Firebase-AppCheck"] = cleanAppCheck;
    }
    var fsRes = UrlFetchApp.fetch(
      "https://firestore.googleapis.com/v1/projects/" + encodeURIComponent(projId) +
        "/databases/(default)/documents/std_users/" + encodeURIComponent(uid),
      {
        headers: fsHeaders,
        muteHttpExceptions: true
      }
    );
    if (fsRes.getResponseCode() === 200) {
      profile = parseFirestoreDocFields(JSON.parse(fsRes.getContentText() || "{}"));
    }
  }

  if (!profile || (profile.role !== "admin" && profile.role !== "qa" && profile.role !== "dev")) {
    return { ok: false, error: "Forbidden: User is not registered in std_users" };
  }

  // 3. אכיפת הרשאות לפי פעולה ומערכת
  if (action === "SAVE_BACKUP" || action === "PING") {
    if (profile.role !== "admin") {
      return { ok: false, error: "Forbidden: Admin role required" };
    }
    return { ok: true, uid: uid, role: profile.role };
  }

  if (
    action === "UPLOAD_IMAGE" ||
    action === "INIT_RESUMABLE_UPLOAD" ||
    action === "FINALIZE_UPLOAD"
  ) {
    if (profile.role === "admin" || profile.allSystems === true) {
      return { ok: true, uid: uid, role: profile.role, allSystems: true, allowedSystems: [] };
    }
    var sysName = String(targetSystem || "").trim();
    var allowed = Array.isArray(profile.allowedSystems) ? profile.allowedSystems : [];
    if (sysName && allowed.indexOf(sysName) !== -1) {
      return { ok: true, uid: uid, role: profile.role, allSystems: false, allowedSystems: allowed };
    }
    return { ok: false, error: "Forbidden: No upload permission for this system" };
  }

  if (action === "GET_MEDIA" || action === "GET_MEDIA_CHUNK") {
    var allowedRead = Array.isArray(profile.allowedSystems) ? profile.allowedSystems : [];
    if (profile.role === "admin" || profile.allSystems === true) {
      return { ok: true, uid: uid, role: profile.role, allSystems: true, allowedSystems: allowedRead };
    }
    var reqSys = String(targetSystem || "").trim();
    if (reqSys && allowedRead.indexOf(reqSys) === -1) {
      return { ok: false, error: "Forbidden: No read permission for this system" };
    }
    return { ok: true, uid: uid, role: profile.role, allSystems: false, allowedSystems: allowedRead };
  }

  return { ok: false, error: "Unknown action" };
}

function isAuthorizedRequest(body) {
  if (isFirebaseAuthConfigured()) {
    var fbCheck = verifyFirebaseUserForAction(
      body.firebaseIdToken,
      body.action,
      body.system,
      body.firebaseAppCheckToken
    );
    if (!fbCheck.ok) return fbCheck;
    if (getConfiguredSecret() && !isSecretValid(body.apiSecret)) {
      return { ok: false, error: "Unauthorized: Invalid API secret" };
    }
    return fbCheck;
  }
  if (!isSecretValid(body.apiSecret)) {
    return { ok: false, error: "Unauthorized: Invalid API secret" };
  }
  return { ok: true };
}

function getOrCreateMainFolder() {
  var folders = DriveApp.getFoldersByName(MAIN_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }
  var folder = DriveApp.createFolder(MAIN_FOLDER_NAME);
  return folder;
}

function getOrCreateSystemFolder(mainFolder, systemName) {
  if (!systemName) return mainFolder;
  var cleanName = String(systemName).replace(/[\\\\/:*?"<>|]/g, "_").trim();
  if (!cleanName) return mainFolder;
  var subFolders = mainFolder.getFoldersByName(cleanName);
  if (subFolders.hasNext()) {
    return subFolders.next();
  }
  return mainFolder.createFolder(cleanName);
}

function normalizeFolderSystemName(name) {
  return String(name || "").replace(/[\\\\/:*?"<>|]/g, "_").trim();
}

function isFileAuthorizedForUser(file, mainFolder, authCheck) {
  var mainId = mainFolder.getId();
  var parents = file.getParents();
  var matchedFolderName = null;
  var insideMainTree = false;

  while (parents.hasNext()) {
    var parent = parents.next();
    if (parent.getId() === mainId) {
      insideMainTree = true;
      matchedFolderName = "";
      break;
    }
    var grandParents = parent.getParents();
    while (grandParents.hasNext()) {
      if (grandParents.next().getId() === mainId) {
        insideMainTree = true;
        matchedFolderName = parent.getName();
        break;
      }
    }
    if (insideMainTree) break;
  }

  if (!insideMainTree) return false;
  if (!authCheck || !authCheck.role || authCheck.role === "admin" || authCheck.allSystems === true) {
    return true;
  }
  if (!matchedFolderName || matchedFolderName === "כללי") {
    return true;
  }
  var allowed = Array.isArray(authCheck.allowedSystems) ? authCheck.allowedSystems : [];
  for (var i = 0; i < allowed.length; i++) {
    if (normalizeFolderSystemName(allowed[i]) === matchedFolderName) {
      return true;
    }
  }
  return false;
}

function getTodayDateKey() {
  var d = new Date();
  var m = d.getMonth() + 1;
  var day = d.getDate();
  return d.getFullYear() + "-" + (m < 10 ? "0" + m : m) + "-" + (day < 10 ? "0" + day : day);
}

function recordAndGetDriveQuota(incrementOps) {
  var todayKey = getTodayDateKey();
  var ops = 0;
  try {
    var props = PropertiesService.getScriptProperties();
    var raw = props.getProperty("TZAVMAN_DAILY_QUOTA");
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.date === todayKey && typeof parsed.ops === "number") {
        ops = parsed.ops;
      }
    }
    if (incrementOps) {
      ops += 1;
      props.setProperty("TZAVMAN_DAILY_QUOTA", JSON.stringify({ date: todayKey, ops: ops }));
    }
  } catch (e) {}

  var usedBytes = null;
  var limitBytes = null;
  try {
    usedBytes = DriveApp.getStorageUsed();
    limitBytes = DriveApp.getStorageLimit();
  } catch (e) {}

  return {
    driveStorageUsedBytes: typeof usedBytes === "number" ? usedBytes : null,
    driveStorageLimitBytes: typeof limitBytes === "number" ? limitBytes : null,
    dailyOperations: ops,
    dailyUrlFetchCalls: ops * 2,
    dailyUrlFetchLimit: 20000,
    dateKey: todayKey
  };
}

function doGet(e) {
  // אינו חושף מזהי תיקיות או קבצים ללא אימות
  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    service: "tzavman-drive-bridge",
    firebaseAuthProtected: isFirebaseAuthConfigured(),
    secretProtected: Boolean(getConfiguredSecret())
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var raw = e.postData.contents;
    var body = JSON.parse(raw);

    var authCheck = isAuthorizedRequest(body);
    if (!authCheck.ok) {
      return ContentService.createTextOutput(JSON.stringify({
        ok: false,
        error: authCheck.error || "Unauthorized"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    var mainFolder = getOrCreateMainFolder();

    // 1. בדיקת חיבור מהירה + נתוני נפח ומכסה יומית (למנהל)
    if (body.action === "PING") {
      var quotaInfo = recordAndGetDriveQuota(true);
      return ContentService.createTextOutput(JSON.stringify({
        ok: true,
        folderName: mainFolder.getName(),
        folderUrl: mainFolder.getUrl(),
        quota: quotaInfo
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 2. העלאת צילום מסך, GIF או סרטון קצר ושמירתו בתיקיית המערכת ב-Google Drive
    if (body.action === "UPLOAD_IMAGE") {
      recordAndGetDriveQuota(true);
      var dataUrl = String(body.dataUrl || "");
      var parts = dataUrl.split(",");
      var base64Data = parts.length > 1 ? parts[1] : parts[0];
      var mimeMatch = dataUrl.match(/^data:([^;,]+)(?:;[^,]*)?;base64,/i);
      var mimeType = mimeMatch ? String(mimeMatch[1]).toLowerCase() : "image/webp";
      var ext =
        mimeType === "video/mp4" ? "mp4" :
        mimeType === "video/webm" ? "webm" :
        mimeType === "video/quicktime" ? "mov" :
        mimeType === "image/gif" ? "gif" :
        mimeType.indexOf("png") !== -1 ? "png" :
        mimeType.indexOf("jpeg") !== -1 || mimeType.indexOf("jpg") !== -1 ? "jpg" :
        "webp";

      var isVideoUpload = mimeType.indexOf("video/") === 0;
      var isGifUpload = mimeType === "image/gif";
      var defaultPrefix = isVideoUpload ? "סרטון_" : isGifUpload ? "אנימציה_" : "צילום_מסך_";
      var targetFolder = getOrCreateSystemFolder(mainFolder, body.system || "כללי");
      var fileName = (body.fileName || (defaultPrefix + new Date().getTime())) + "." + ext;

      var decoded = Utilities.base64Decode(base64Data);
      var blob = Utilities.newBlob(decoded, mimeType, fileName);
      var file = targetFolder.createFile(blob);

      // מתן הרשאת צפייה בקישור כדי שכל המכשירים והטלפונים יראו את התמונה/הסרטון מיד
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      var fileId = file.getId();
      var thumbnailUrl = "https://drive.google.com/thumbnail?id=" + fileId + "&sz=" + (isVideoUpload ? "w800" : "w1600");
      var mediaUrl = isVideoUpload
        ? "https://drive.google.com/file/d/" + fileId + "/preview"
        : isGifUpload
        ? "https://lh3.googleusercontent.com/d/" + fileId + "#gif"
        : thumbnailUrl;

      return ContentService.createTextOutput(JSON.stringify({
        ok: true,
        fileId: fileId,
        imageUrl: mediaUrl,
        mediaUrl: mediaUrl,
        thumbnailUrl: thumbnailUrl,
        webViewLink: file.getUrl()
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 3. שמירת קובץ גיבוי אוטומטי של מסד הנתונים ב-Google Drive
    if (body.action === "SAVE_BACKUP") {
      recordAndGetDriveQuota(true);
      var backupName = "tzavman_auto_backup.json";
      var existing = mainFolder.getFilesByName(backupName);
      var content = JSON.stringify(body.payload, null, 2);
      if (existing.hasNext()) {
        var f = existing.next();
        f.setContent(content);
      } else {
        mainFolder.createFile(backupName, content, MimeType.PLAIN_TEXT);
      }
      return ContentService.createTextOutput(JSON.stringify({
        ok: true
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 4. פתיחת סשן העלאה ישירה בחתיכות (Resumable Upload עד 150MB) דרך Drive API v3 עם אימות Origin קשיח
    if (body.action === "INIT_RESUMABLE_UPLOAD") {
      var clientOrigin = String(body.clientOrigin || "").trim();
      if (!isAllowedClientOrigin(clientOrigin)) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Forbidden: Client origin not allowed"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var initMime = String(body.mimeType || "video/mp4").split(";")[0].toLowerCase().trim();
      if (!isAllowedMediaMimeType(initMime)) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Forbidden: Unsupported media MIME type"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var initSize = Math.floor(Number(body.fileSize) || 0);
      var MAX_RESUMABLE_BYTES = 150 * 1024 * 1024;
      if (initSize <= 0 || initSize > MAX_RESUMABLE_BYTES) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          code: "TOO_LARGE",
          error: "File size exceeds 150MB limit"
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var initExt = getExtensionForMediaMime(initMime);
      var initBaseName = String(body.fileName || ("סרטון_" + new Date().getTime()))
        .replace(/[\\\\/:*?"<>|]/g, "_")
        .trim();
      if (!initBaseName) initBaseName = "סרטון_" + new Date().getTime();
      var initFinalName =
        initBaseName.toLowerCase().slice(-(initExt.length + 1)) === "." + initExt
          ? initBaseName
          : initBaseName + "." + initExt;

      var initFolder = getOrCreateSystemFolder(mainFolder, body.system || "כללי");
      var initRes = UrlFetchApp.fetch(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size",
        {
          method: "post",
          contentType: "application/json; charset=UTF-8",
          headers: {
            Authorization: "Bearer " + ScriptApp.getOAuthToken(),
            Origin: clientOrigin,
            "X-Upload-Content-Type": initMime,
            "X-Upload-Content-Length": String(initSize)
          },
          payload: JSON.stringify({
            name: initFinalName,
            mimeType: initMime,
            parents: [initFolder.getId()]
          }),
          muteHttpExceptions: true
        }
      );

      var initCode = initRes.getResponseCode();
      var uploadUrl = getHeaderCaseInsensitive(initRes.getAllHeaders(), "location");
      if (
        initCode !== 200 ||
        !uploadUrl ||
        uploadUrl.indexOf("https://www.googleapis.com/upload/drive/v3/files") !== 0
      ) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Failed to initialize resumable upload (" + initCode + ")"
        })).setMimeType(ContentService.MimeType.JSON);
      }

      recordAndGetDriveQuota(true);
      return ContentService.createTextOutput(JSON.stringify({
        ok: true,
        uploadUrl: uploadUrl
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 5. סיום העלאה ישירה: אימות שיוך הקובץ לתיקיית המערכת המורשית והגדרת הרשאת צפייה בקישור
    if (body.action === "FINALIZE_UPLOAD") {
      var finFileId = String(body.fileId || "").trim();
      if (!finFileId || !/^[A-Za-z0-9_-]{10,120}$/.test(finFileId)) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Invalid fileId"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var finFile = DriveApp.getFileById(finFileId);
      if (!isSafeDriveMediaFile(finFile)) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Forbidden: Only video/image media files are allowed"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      if (!isFileAuthorizedForUser(finFile, mainFolder, authCheck)) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Forbidden: No permission to finalize this media file"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      finFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      var finMime = String(finFile.getMimeType() || "").toLowerCase();
      var finIsVideo = body.mediaType === "video" || finMime.indexOf("video/") === 0;
      var finIsGif = body.mediaType === "gif" || finMime === "image/gif";
      var finThumbUrl =
        "https://drive.google.com/thumbnail?id=" + finFileId + "&sz=" + (finIsVideo ? "w800" : "w1600");
      var finMediaUrl = finIsVideo
        ? "https://drive.google.com/file/d/" + finFileId + "/preview"
        : finIsGif
        ? "https://lh3.googleusercontent.com/d/" + finFileId + "#gif"
        : finThumbUrl;

      return ContentService.createTextOutput(JSON.stringify({
        ok: true,
        fileId: finFileId,
        imageUrl: finMediaUrl,
        mediaUrl: finMediaUrl,
        thumbnailUrl: finThumbUrl,
        webViewLink: finFile.getUrl()
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 6. שליפת וידאו/מדיה קטנה (<= 15MB) בקריאה אחת באיכות מקורית (תאימות מלאה אחורה)
    if (body.action === "GET_MEDIA") {
      var reqFileId = String(body.fileId || "").trim();
      if (!reqFileId || !/^[A-Za-z0-9_-]{10,120}$/.test(reqFileId)) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Invalid fileId"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var mediaFile = DriveApp.getFileById(reqFileId);
      if (mediaFile.isTrashed()) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Forbidden: Media file is trashed"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var mediaNameLower = String(mediaFile.getName() || "").toLowerCase();
      var rawFileMime = String(mediaFile.getMimeType() || "").toLowerCase();
      if (
        mediaNameLower === "tzavman_auto_backup.json" ||
        !isSafeDriveMediaFile(mediaFile)
      ) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Forbidden: Only video/image media files are allowed"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      if (!isFileAuthorizedForUser(mediaFile, mainFolder, authCheck)) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Forbidden: No read permission for this media file"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var mediaSize = mediaFile.getSize();
      var MAX_DIRECT_MEDIA_BYTES = 15 * 1024 * 1024;
      if (mediaSize > MAX_DIRECT_MEDIA_BYTES) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          code: "USE_CHUNKED",
          totalSize: mediaSize,
          mimeType: rawFileMime || "video/mp4",
          error: "Media exceeds single-shot limit; use GET_MEDIA_CHUNK"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      recordAndGetDriveQuota(true);
      var mediaBlob = mediaFile.getBlob();
      var mediaMime = String(mediaBlob.getContentType() || mediaFile.getMimeType() || "video/mp4");
      var mediaB64 = Utilities.base64Encode(mediaBlob.getBytes());
      return ContentService.createTextOutput(JSON.stringify({
        ok: true,
        fileId: reqFileId,
        mimeType: mediaMime,
        sizeBytes: mediaSize,
        base64: mediaB64
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // 7. שליפת סרטון גדול בחתיכות (~6MB לכל חתיכה) דרך Drive API v3 עם Range header (עד 150MB ללא חריגת זיכרון)
    if (body.action === "GET_MEDIA_CHUNK") {
      var chunkFileId = String(body.fileId || "").trim();
      if (!chunkFileId || !/^[A-Za-z0-9_-]{10,120}$/.test(chunkFileId)) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Invalid fileId"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var chunkFile = DriveApp.getFileById(chunkFileId);
      if (!isSafeDriveMediaFile(chunkFile)) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Forbidden: Only video/image media files are allowed"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      if (!isFileAuthorizedForUser(chunkFile, mainFolder, authCheck)) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Forbidden: No read permission for this media file"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var totalSize = chunkFile.getSize();
      var MAX_CHUNKED_MEDIA_BYTES = 150 * 1024 * 1024;
      if (totalSize <= 0 || totalSize > MAX_CHUNKED_MEDIA_BYTES) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          code: "TOO_LARGE",
          totalSize: totalSize,
          error: "Media exceeds 150MB chunked streaming limit"
        })).setMimeType(ContentService.MimeType.JSON);
      }

      var MAX_CHUNK_BYTES = 6 * 1024 * 1024;
      var rangeStart = Math.max(0, Math.floor(Number(body.start) || 0));
      if (rangeStart >= totalSize) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Range start exceeds file size"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      var requestedEnd =
        body.end !== undefined && body.end !== null
          ? Math.floor(Number(body.end))
          : rangeStart + MAX_CHUNK_BYTES - 1;
      var rangeEnd = Math.min(
        totalSize - 1,
        Math.max(rangeStart, requestedEnd),
        rangeStart + MAX_CHUNK_BYTES - 1
      );

      var rangeRes = UrlFetchApp.fetch(
        "https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(chunkFileId) + "?alt=media",
        {
          method: "get",
          headers: {
            Authorization: "Bearer " + ScriptApp.getOAuthToken(),
            Range: "bytes=" + rangeStart + "-" + rangeEnd
          },
          muteHttpExceptions: true
        }
      );

      var rangeCode = rangeRes.getResponseCode();
      if (rangeCode !== 206 && rangeCode !== 200) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: "Failed to fetch media range (" + rangeCode + ")"
        })).setMimeType(ContentService.MimeType.JSON);
      }

      if (rangeStart === 0) {
        recordAndGetDriveQuota(true);
      }
      var chunkBytes = rangeRes.getContent();
      var chunkB64 = Utilities.base64Encode(chunkBytes);
      var chunkMime = String(chunkFile.getMimeType() || "video/mp4");
      return ContentService.createTextOutput(JSON.stringify({
        ok: true,
        fileId: chunkFileId,
        mimeType: chunkMime,
        totalSize: totalSize,
        start: rangeStart,
        end: rangeStart + chunkBytes.length - 1,
        chunkBytes: chunkBytes.length,
        base64: chunkB64
      })).setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      error: "Unknown action"
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      error: String(err)
    })).setMimeType(ContentService.MimeType.JSON);
  }
}
`;

export function isValidGoogleAppsScriptUrl(url: string | undefined | null): boolean {
  if (!url || typeof url !== 'string') return false;
  return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec(?:\?.*)?$/i.test(
    url.trim()
  );
}

export function getSavedGoogleDriveUrl(): string {
  try {
    const saved = (localStorage.getItem(GDRIVE_URL_STORAGE_KEY) || '').trim();
    return isValidGoogleAppsScriptUrl(saved) ? saved : '';
  } catch {
    return '';
  }
}

export function setSavedGoogleDriveUrl(url: string) {
  try {
    const cleaned = url.trim();
    if (cleaned && isValidGoogleAppsScriptUrl(cleaned)) {
      localStorage.setItem(GDRIVE_URL_STORAGE_KEY, cleaned);
    } else if (!cleaned) {
      localStorage.removeItem(GDRIVE_URL_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function getSavedGoogleDriveSecret(): string {
  try {
    return (localStorage.getItem(GDRIVE_SECRET_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setSavedGoogleDriveSecret(secret: string) {
  try {
    const cleaned = secret.trim();
    if (cleaned) {
      localStorage.setItem(GDRIVE_SECRET_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(GDRIVE_SECRET_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export type GoogleDriveBridgeAction =
  | 'PING'
  | 'UPLOAD_IMAGE'
  | 'SAVE_BACKUP'
  | 'GET_MEDIA'
  | 'INIT_RESUMABLE_UPLOAD'
  | 'FINALIZE_UPLOAD'
  | 'GET_MEDIA_CHUNK';

export function buildGoogleDriveRequestBody(
  action: GoogleDriveBridgeAction,
  extra: Record<string, unknown> = {},
  explicitSecret?: string,
  firebaseIdToken?: string | null,
  firebaseAppCheckToken?: string | null
): Record<string, unknown> {
  const secret = (explicitSecret !== undefined ? explicitSecret : getSavedGoogleDriveSecret()).trim();
  const cleanToken = typeof firebaseIdToken === 'string' ? firebaseIdToken.trim() : '';
  const cleanAppCheck = typeof firebaseAppCheckToken === 'string' ? firebaseAppCheckToken.trim() : '';
  return {
    action,
    ...(secret ? { apiSecret: secret } : {}),
    ...(cleanToken ? { firebaseIdToken: cleanToken } : {}),
    ...(cleanAppCheck ? { firebaseAppCheckToken: cleanAppCheck } : {}),
    ...extra
  };
}

export async function buildGoogleDriveRequestBodyAsync(
  action: GoogleDriveBridgeAction,
  extra: Record<string, unknown> = {},
  explicitSecret?: string
): Promise<Record<string, unknown>> {
  let token: string | null = null;
  if (firebaseIdTokenProvider) {
    try {
      token = await firebaseIdTokenProvider();
    } catch {
      token = null;
    }
  }
  let appCheckToken: string | null = null;
  if (firebaseAppCheckTokenProvider) {
    try {
      appCheckToken = await firebaseAppCheckTokenProvider();
    } catch {
      appCheckToken = null;
    }
  }
  return buildGoogleDriveRequestBody(action, extra, explicitSecret, token, appCheckToken);
}

export function isDataUrlImage(str: string): boolean {
  return typeof str === 'string' && str.startsWith('data:image/');
}

export function isDataUrlMedia(str: string): boolean {
  return isInlineDataUrlMedia(str);
}

/**
 * בודק חיבור מול ה-Web App של Google Drive ומחזיר את שם התיקייה והקישור אליה
 */
export async function testGoogleDriveConnection(
  scriptUrl: string,
  explicitSecret?: string
): Promise<{
  ok: boolean;
  folderName?: string;
  folderUrl?: string;
  quota?: GoogleDriveQuotaInfo;
  error?: string;
}> {
  const cleaned = scriptUrl.trim();
  if (!isValidGoogleAppsScriptUrl(cleaned)) {
    return {
      ok: false,
      error: 'הכתובת חייבת להתחיל ב-https://script.google.com/macros/s/... ולהסתיים ב-/exec'
    };
  }

  try {
    const reqBody = await buildGoogleDriveRequestBodyAsync('PING', {}, explicitSecret);
    const res = await fetch(cleaned, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(reqBody),
      redirect: 'follow'
    });
    if (!res.ok) {
      return { ok: false, error: `שגיאת שרת (${res.status})` };
    }
    const data = await res.json();
    if (data && data.ok) {
      const q = data.quota;
      const parsedQuota: GoogleDriveQuotaInfo | undefined =
        q && typeof q === 'object'
          ? {
              driveStorageUsedBytes:
                typeof q.driveStorageUsedBytes === 'number' ? q.driveStorageUsedBytes : null,
              driveStorageLimitBytes:
                typeof q.driveStorageLimitBytes === 'number' ? q.driveStorageLimitBytes : null,
              dailyOperations: Number(q.dailyOperations) || 0,
              dailyUrlFetchCalls: Number(q.dailyUrlFetchCalls) || 0,
              dailyUrlFetchLimit: Number(q.dailyUrlFetchLimit) || 20000,
              dateKey: typeof q.dateKey === 'string' ? q.dateKey : new Date().toISOString().slice(0, 10)
            }
          : undefined;
      return {
        ok: true,
        folderName: data.folderName,
        folderUrl: data.folderUrl,
        ...(parsedQuota ? { quota: parsedQuota } : {})
      };
    }
    return { ok: false, error: data?.error || 'תגובה לא תקינה מהסקריפט' };
  } catch (err: any) {
    return {
      ok: false,
      error:
        err?.message ||
        'לא ניתן להתחבר לסקריפט. ודא שהגדרת "Who has access: Anyone" בעת הפרסום (Deploy).'
    };
  }
}

/**
 * שולף נתוני נפח Google Drive (5TB) ומכסה יומית מ-Apps Script (מנהל בלבד)
 */
export async function fetchGoogleDriveQuota(): Promise<{
  connected: boolean;
  quota: GoogleDriveQuotaInfo | null;
  error?: string;
}> {
  const scriptUrl = getSavedGoogleDriveUrl();
  if (!scriptUrl) {
    return { connected: false, quota: null };
  }
  const res = await testGoogleDriveConnection(scriptUrl);
  if (!res.ok) {
    return { connected: true, quota: null, error: res.error };
  }
  return { connected: true, quota: res.quota || null };
}

/**
 * ממיר תגובת Apps Script (גם גרסה ותיקה וגם חדשה) לקישור מדיה קנוני ומאובטח:
 * - וידאו → https://drive.google.com/file/d/<fileId>/preview (+ thumbnail אוטומטי)
 * - GIF מונפש → https://lh3.googleusercontent.com/d/<fileId>#gif (לשמירת האנימציה!)
 * - תמונה רגילה → https://drive.google.com/thumbnail?id=<fileId>&sz=w1600
 */
export function resolveUploadedDriveMediaUrl(
  json: GoogleDriveUploadResult,
  inputKind: 'image' | 'gif' | 'video'
): { safeUrl: string | null; fileId?: string; thumbnailUrl?: string } {
  const fileId =
    (typeof json.fileId === 'string' && json.fileId.trim()) ||
    extractGoogleDriveFileId(json.mediaUrl || '') ||
    extractGoogleDriveFileId(json.imageUrl || '') ||
    extractGoogleDriveFileId(json.webViewLink || '') ||
    undefined;

  if (inputKind === 'video') {
    const previewUrl =
      (fileId ? buildDriveVideoPreviewUrl(fileId) : null) ||
      sanitizeMediaUrl(json.mediaUrl || json.imageUrl || json.webViewLink);
    const safeUrl = sanitizeMediaUrl(previewUrl);
    const thumbnailUrl = fileId ? buildDriveThumbnailUrl(fileId, 800) || undefined : undefined;
    return { safeUrl, fileId, thumbnailUrl };
  }

  if (inputKind === 'gif') {
    const gifUrl =
      (fileId ? buildDriveGifUrl(fileId) : null) ||
      sanitizeMediaUrl(json.mediaUrl || json.imageUrl);
    const safeUrl = sanitizeMediaUrl(gifUrl);
    const thumbnailUrl = fileId ? buildDriveThumbnailUrl(fileId, 1600) || undefined : undefined;
    return { safeUrl, fileId, thumbnailUrl };
  }

  const candidate =
    json.imageUrl || json.mediaUrl || (fileId ? buildDriveThumbnailUrl(fileId, 1600) : null);
  const safeUrl = sanitizeMediaUrl(candidate);
  return { safeUrl, fileId, thumbnailUrl: safeUrl || undefined };
}

/**
 * שולח POST בבקשת CORS פשוטה (fetch + text/plain ללא XHR upload listener כדי שלא תישלח בקשת OPTIONS שנדחית ע"י Apps Script),
 * ומדווח התקדמות חלקה מבוססת-שלבים (uploading עד ~90% -> processing -> 100%).
 */
async function postTextWithStagedProgress(
  url: string,
  bodyStr: string,
  onProgress?: (progress: GoogleDriveUploadProgress) => void
): Promise<{ ok: boolean; status: number; text: string }> {
  let timer: ReturnType<typeof setInterval> | null = null;

  if (onProgress) {
    // Estimate expected upload duration gently from payload size (min 2.5s, max 18s)
    const payloadMb = Math.max(0.5, bodyStr.length / (1024 * 1024));
    const estimatedMs = Math.min(18_000, Math.max(2_500, payloadMb * 850));
    const startedAt = Date.now();
    let currentPct = 4;
    onProgress({ percent: currentPct, phase: 'uploading' });

    timer = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const ratio = elapsed / estimatedMs;
      // Smooth asymptotic curve approaching 90%, then transitions to processing (~95%)
      if (ratio < 1.15) {
        const target = Math.min(90, Math.round(4 + 86 * (1 - Math.exp(-2.1 * ratio))));
        if (target > currentPct) {
          currentPct = target;
          onProgress({ percent: currentPct, phase: 'uploading' });
        }
      } else if (currentPct < 95) {
        currentPct = Math.min(95, currentPct + 1);
        onProgress({
          percent: currentPct,
          phase: currentPct >= 92 ? 'processing' : 'uploading'
        });
      }
    }, 220);
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: bodyStr,
      redirect: 'follow'
    });
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    onProgress?.({ percent: 97, phase: 'processing' });
    const text = await res.text();
    onProgress?.({ percent: 100, phase: 'processing' });
    return {
      ok: res.ok,
      status: res.status,
      text
    };
  } finally {
    if (timer) {
      clearInterval(timer);
    }
  }
}

/**
 * מעלה מדיה בודדת (תמונה, GIF מונפש או סרטון קצר ב-Base64) לענן
 * עם בקשת fetch פשוטה ללא CORS preflight ומעקב התקדמות חלק מבוסס-שלבים.
 */
export async function uploadMediaToGoogleDriveDetailed(
  dataUrl: string,
  meta?: {
    system?: string;
    testCaseId?: string;
    label?: string;
    onProgress?: (progress: GoogleDriveUploadProgress) => void;
  }
): Promise<GoogleDriveMediaUploadOutcome> {
  const scriptUrl = getSavedGoogleDriveUrl();
  if (!scriptUrl) {
    return { ok: false, url: dataUrl, usedDrive: false, error: 'אחסון הענן אינו מוגדר כרגע' };
  }
  if (!isInlineDataUrlMedia(dataUrl)) {
    return { ok: true, url: dataUrl, usedDrive: false };
  }

  const isVideo = isDataUrlVideo(dataUrl);
  const isGif = !isVideo && isDataUrlGif(dataUrl);
  const inputKind: 'image' | 'gif' | 'video' = isVideo ? 'video' : isGif ? 'gif' : 'image';
  // Normalize video dataUrl (;codecs=... stripped) so existing deployed Apps Script parses mimeType accurately
  const payloadDataUrl = isVideo ? normalizeVideoDataUrl(dataUrl) : dataUrl;

  try {
    const prefix = isVideo ? 'סרטון' : isGif ? 'אנימציה' : 'מערכת';
    const fileName = `${prefix}_${meta?.system || 'כללי'}_תסריט_${meta?.testCaseId || '0'}_${Date.now()}`;
    const reqBody = await buildGoogleDriveRequestBodyAsync('UPLOAD_IMAGE', {
      dataUrl: payloadDataUrl,
      system: meta?.system || 'כללי',
      fileName,
      mediaType: inputKind
    });

    const res = await postTextWithStagedProgress(
      scriptUrl,
      JSON.stringify(reqBody),
      meta?.onProgress
    );

    if (!res.ok) {
      return {
        ok: false,
        url: payloadDataUrl,
        usedDrive: false,
        error: `שגיאת שרת אחסון (${res.status})`
      };
    }

    const json = JSON.parse(res.text || '{}') as GoogleDriveUploadResult;
    if (json && json.ok) {
      const resolved = resolveUploadedDriveMediaUrl(json, inputKind);
      if (resolved.safeUrl) {
        return {
          ok: true,
          url: resolved.safeUrl,
          usedDrive: true,
          fileId: resolved.fileId,
          thumbnailUrl: resolved.thumbnailUrl
        };
      }
    }

    return {
      ok: false,
      url: payloadDataUrl,
      usedDrive: false,
      error: json?.error || 'לא התקבל קישור תקין משרת האחסון'
    };
  } catch (err: any) {
    return {
      ok: false,
      url: payloadDataUrl,
      usedDrive: false,
      error: err?.message || 'שגיאת תקשורת בעת העלאת הקובץ'
    };
  }
}

/**
 * מעלה מדיה בודדת (תמונה / GIF / וידאו Base64) ל-Google Drive ומחזיר קישור קל ומהיר (תאימות מלאה אחורה)
 */
export async function uploadMediaToGoogleDrive(
  dataUrl: string,
  meta?: { system?: string; testCaseId?: string; label?: string }
): Promise<string> {
  const outcome = await uploadMediaToGoogleDriveDetailed(dataUrl, meta);
  return outcome.ok && outcome.url ? outcome.url : dataUrl;
}

export async function uploadImageToGoogleDrive(
  dataUrl: string,
  meta?: { system?: string; testCaseId?: string; label?: string }
): Promise<string> {
  return uploadMediaToGoogleDrive(dataUrl, meta);
}

export async function uploadScreenshotToGoogleDrive(
  dataUrl: string,
  meta?: { system?: string; testCaseId?: string; label?: string }
): Promise<string> {
  return uploadMediaToGoogleDrive(dataUrl, meta);
}

/**
 * מעלה מערך של צילומי מסך ומדיה ל-Google Drive (רק אלו שעדיין ב-Base64) ומחזיר מערך קישורים קלים
 */
export async function uploadScreenshotsArrayToGoogleDrive(
  screenshots: string[],
  meta?: { system?: string; testCaseId?: string }
): Promise<string[]> {
  const scriptUrl = getSavedGoogleDriveUrl();
  if (!scriptUrl || !Array.isArray(screenshots) || screenshots.length === 0) {
    return screenshots;
  }

  const results = await Promise.all(
    screenshots.map((media, idx) => {
      if (!isInlineDataUrlMedia(media)) return Promise.resolve(media);
      const isVid = isDataUrlVideo(media);
      return uploadMediaToGoogleDrive(media, {
        system: meta?.system,
        testCaseId: `${meta?.testCaseId || '0'}_${isVid ? 'סרטון' : 'תמונה'}_${idx + 1}`
      });
    })
  );

  return results;
}

export type CloudMediaFetchResult =
  | {
      ok: true;
      blob: Blob;
      mimeType: string;
      fromCache: boolean;
    }
  | {
      ok: false;
      reason: 'NOT_CONNECTED' | 'UNSUPPORTED_ACTION' | 'TOO_LARGE' | 'FORBIDDEN' | 'ERROR';
      error?: string;
    };

export function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const cleanB64 = String(base64 || '').replace(/\s+/g, '');
  const binStr = atob(cleanB64);
  const bytes = new Uint8Array(new ArrayBuffer(binStr.length));
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return bytes;
}

export function base64ToMediaBlob(base64: string, mimeType = 'video/mp4'): Blob {
  const bytes = base64ToUint8Array(base64);
  const cleanMime = String(mimeType || 'video/mp4').split(';')[0].trim() || 'video/mp4';
  return new Blob([bytes], { type: cleanMime });
}

function readBlobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('שגיאה בקריאת הקובץ'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(blob);
  });
}

function getSafeExtFromMime(mimeType: string): string {
  const clean = String(mimeType || '').split(';')[0].toLowerCase().trim();
  if (clean === 'video/mp4') return 'mp4';
  if (clean === 'video/webm') return 'webm';
  if (clean === 'video/quicktime') return 'mov';
  if (clean === 'image/gif') return 'gif';
  if (clean.includes('png')) return 'png';
  if (clean.includes('jpeg') || clean.includes('jpg')) return 'jpg';
  return 'webp';
}

/**
 * מעלה Blob/File ישירות לענן בחתיכות בינאריות (Resumable Upload של 6MB לחתיכה)
 * עם אחוזי התקדמות אמיתיים 0%->100%, אפס דחיסה, וללא המרת קבצים גדולים ל-Base64 בזיכרון.
 */
export async function uploadBlobViaResumableSession(
  blob: Blob,
  options: {
    scriptUrl: string;
    fileName: string;
    mimeType: string;
    system: string;
    inputKind: 'image' | 'gif' | 'video';
    clientOrigin?: string;
    chunkSizeBytes?: number;
    onProgress?: (progress: GoogleDriveUploadProgress) => void;
    fetchImpl?: typeof fetch;
  }
): Promise<
  | (GoogleDriveMediaUploadOutcome & { ok: true })
  | {
      ok: false;
      canFallbackToLegacy: boolean;
      reason: 'ORIGIN_NOT_ALLOWED' | 'UNSUPPORTED_ACTION' | 'TOO_LARGE' | 'FORBIDDEN' | 'ERROR';
      error: string;
    }
> {
  const fetcher = options.fetchImpl || fetch;
  const origin =
    options.clientOrigin !== undefined
      ? options.clientOrigin
      : typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '';

  if (!isAllowedResumableOrigin(origin)) {
    return {
      ok: false,
      canFallbackToLegacy: true,
      reason: 'ORIGIN_NOT_ALLOWED',
      error: 'מקור הדפדפן אינו תומך בהעלאה ישירה בחתיכות'
    };
  }

  if (!blob || blob.size <= 0 || blob.size > MAX_VIDEO_DRIVE_BYTES) {
    return {
      ok: false,
      canFallbackToLegacy: false,
      reason: 'TOO_LARGE',
      error: 'גודל הקובץ חורג מהמגבלה המותרת (150MB)'
    };
  }

  const cleanMime = String(options.mimeType || 'video/mp4').split(';')[0].toLowerCase().trim() || 'video/mp4';

  try {
    options.onProgress?.({
      percent: 1,
      phase: 'uploading',
      loadedBytes: 0,
      totalBytes: blob.size
    });

    // 1. Initialize authenticated resumable upload session via Apps Script (CORS-simple POST)
    const initBody = await buildGoogleDriveRequestBodyAsync('INIT_RESUMABLE_UPLOAD', {
      fileName: options.fileName,
      mimeType: cleanMime,
      fileSize: blob.size,
      system: options.system || 'כללי',
      clientOrigin: origin
    });

    const initRes = await fetcher(options.scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(initBody),
      redirect: 'follow'
    });

    if (!initRes.ok) {
      return {
        ok: false,
        canFallbackToLegacy: true,
        reason: 'ERROR',
        error: `שגיאת שרת אחסון (${initRes.status})`
      };
    }

    const initJson = (await initRes.json()) as {
      ok?: boolean;
      uploadUrl?: string;
      code?: string;
      error?: string;
    };

    if (!initJson?.ok || typeof initJson.uploadUrl !== 'string') {
      const errText = String(initJson?.error || '');
      if (/unknown action/i.test(errText)) {
        return {
          ok: false,
          canFallbackToLegacy: true,
          reason: 'UNSUPPORTED_ACTION',
          error: 'שרת האחסון עדיין בגרסה קודמת שאינה תומכת בהעלאת קבצים גדולים'
        };
      }
      if (initJson?.code === 'TOO_LARGE') {
        return {
          ok: false,
          canFallbackToLegacy: false,
          reason: 'TOO_LARGE',
          error: 'הקובץ חורג ממגבלת 150MB'
        };
      }
      if (/forbidden|unauthorized/i.test(errText)) {
        return {
          ok: false,
          canFallbackToLegacy: false,
          reason: 'FORBIDDEN',
          error: 'אין הרשאת העלאה למערכת זו'
        };
      }
      return {
        ok: false,
        canFallbackToLegacy: true,
        reason: 'ERROR',
        error: 'לא ניתן להתחיל העלאה כרגע'
      };
    }

    const uploadUrl = initJson.uploadUrl.trim();
    if (!uploadUrl.startsWith('https://www.googleapis.com/upload/drive/v3/files')) {
      return {
        ok: false,
        canFallbackToLegacy: true,
        reason: 'ERROR',
        error: 'כתובת העלאה לא תקינה מהשרת'
      };
    }

    // 2. Upload raw binary chunks directly to resumable session with real 0%->95% progress
    const chunkSize = options.chunkSizeBytes || RESUMABLE_UPLOAD_CHUNK_BYTES;
    const chunks = computeByteChunkRanges(blob.size, chunkSize);
    let uploadedFileId: string | undefined;

    for (let idx = 0; idx < chunks.length; idx++) {
      const range = chunks[idx];
      const isLastChunk = idx === chunks.length - 1;
      const chunkSlice = blob.slice(range.start, range.end + 1);

      let chunkRes: Response | null = null;
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          chunkRes = await fetcher(uploadUrl, {
            method: 'PUT',
            headers: {
              'Content-Type': cleanMime,
              'Content-Range': `bytes ${range.start}-${range.end}/${blob.size}`
            },
            body: chunkSlice,
            redirect: 'manual'
          });
          if (chunkRes.status === 308 || chunkRes.status === 200 || chunkRes.status === 201) {
            break;
          }
          // Transient 5xx retry once
          if (chunkRes.status >= 500 && attempt === 0) {
            await new Promise((r) => setTimeout(r, 600));
            continue;
          }
          break;
        } catch (err) {
          lastErr = err;
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 600));
          }
        }
      }

      if (!chunkRes) {
        return {
          ok: false,
          canFallbackToLegacy: true,
          reason: 'ERROR',
          error: lastErr instanceof Error ? lastErr.message : 'שגיאת רשת בזמן העלאת הסרטון'
        };
      }

      if (!isLastChunk && chunkRes.status !== 308 && chunkRes.status !== 200 && chunkRes.status !== 201) {
        return {
          ok: false,
          canFallbackToLegacy: true,
          reason: 'ERROR',
          error: `שגיאה בהעלאת חלק מהסרטון (${chunkRes.status})`
        };
      }

      if (isLastChunk) {
        if (chunkRes.status !== 200 && chunkRes.status !== 201) {
          return {
            ok: false,
            canFallbackToLegacy: true,
            reason: 'ERROR',
            error: `שגיאה בסיום העלאת הסרטון (${chunkRes.status})`
          };
        }
        const finalUploadJson = (await chunkRes.json()) as { id?: string };
        uploadedFileId = typeof finalUploadJson?.id === 'string' ? finalUploadJson.id.trim() : undefined;
      }

      const uploadedSoFar = range.end + 1;
      const pct = Math.min(95, Math.max(2, Math.round((uploadedSoFar / blob.size) * 95)));
      options.onProgress?.({
        percent: pct,
        phase: 'uploading',
        loadedBytes: uploadedSoFar,
        totalBytes: blob.size
      });
    }

    if (!isValidDriveFileId(uploadedFileId)) {
      return {
        ok: false,
        canFallbackToLegacy: true,
        reason: 'ERROR',
        error: 'לא התקבל מזהה קובץ בסיום ההעלאה'
      };
    }

    // 3. Finalize permissions & canonical URL via authenticated Apps Script action
    options.onProgress?.({
      percent: 97,
      phase: 'processing',
      loadedBytes: blob.size,
      totalBytes: blob.size
    });

    const finBody = await buildGoogleDriveRequestBodyAsync('FINALIZE_UPLOAD', {
      fileId: uploadedFileId,
      system: options.system || 'כללי',
      mediaType: options.inputKind
    });

    const finRes = await fetcher(options.scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(finBody),
      redirect: 'follow'
    });

    if (!finRes.ok) {
      return {
        ok: false,
        canFallbackToLegacy: false,
        reason: 'ERROR',
        error: `שגיאה באישור הרשאות הקובץ (${finRes.status})`
      };
    }

    const finJson = (await finRes.json()) as GoogleDriveUploadResult;
    if (finJson && finJson.ok) {
      const resolved = resolveUploadedDriveMediaUrl(finJson, options.inputKind);
      if (resolved.safeUrl) {
        options.onProgress?.({
          percent: 100,
          phase: 'processing',
          loadedBytes: blob.size,
          totalBytes: blob.size
        });
        return {
          ok: true,
          url: resolved.safeUrl,
          usedDrive: true,
          fileId: resolved.fileId || uploadedFileId,
          thumbnailUrl: resolved.thumbnailUrl
        };
      }
    }

    return {
      ok: false,
      canFallbackToLegacy: false,
      reason: 'ERROR',
      error: 'לא ניתן להשלים את שמירת הקובץ כרגע'
    };
  } catch {
    return {
      ok: false,
      canFallbackToLegacy: true,
      reason: 'ERROR',
      error: 'שגיאת תקשורת בעת העלאת הקובץ'
    };
  }
}

/**
 * מעלה קובץ מדיה (File / Blob — במיוחד סרטונים עד 150MB באיכות מקורית 100%):
 * - עבור סרטונים (או קבצים מעל 12MB): מנסה קודם Resumable Upload ישיר בחתיכות עם אחוזי התקדמות אמיתיים.
 * - במקרה של שרת ישן (Unknown action) וקובץ <= 15MB: fallback חלק אוטומטי ל-UPLOAD_IMAGE הקיים.
 */
export async function uploadMediaFileToGoogleDriveDetailed(
  file: File | Blob,
  meta?: {
    system?: string;
    testCaseId?: string;
    onProgress?: (progress: GoogleDriveUploadProgress) => void;
    scriptUrlOverride?: string;
    clientOriginOverride?: string;
    chunkSizeBytes?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<GoogleDriveMediaUploadOutcome> {
  const scriptUrl = meta?.scriptUrlOverride || getSavedGoogleDriveUrl();
  if (!scriptUrl) {
    return { ok: false, url: '', usedDrive: false, error: 'אחסון הענן אינו מוגדר כרגע' };
  }

  const isVid = isVideoFile(file);
  const isGif = !isVid && isGifFile(file);
  const inputKind: 'image' | 'gif' | 'video' = isVid ? 'video' : isGif ? 'gif' : 'image';
  const rawMime = getNormalizedFileMime(file) || (isVid ? 'video/mp4' : isGif ? 'image/gif' : 'image/webp');
  const ext = getSafeExtFromMime(rawMime);
  const prefix = isVid ? 'סרטון' : isGif ? 'אנימציה' : 'מערכת';
  const fileName = `${prefix}_${meta?.system || 'כללי'}_תסריט_${meta?.testCaseId || '0'}_${Date.now()}.${ext}`;

  const shouldTryResumable = isVid || file.size > 12 * 1024 * 1024;
  if (shouldTryResumable) {
    const resumableOutcome = await uploadBlobViaResumableSession(file, {
      scriptUrl,
      fileName,
      mimeType: rawMime,
      system: meta?.system || 'כללי',
      inputKind,
      clientOrigin: meta?.clientOriginOverride,
      chunkSizeBytes: meta?.chunkSizeBytes,
      onProgress: meta?.onProgress,
      fetchImpl: meta?.fetchImpl
    });

    if (resumableOutcome.ok) {
      return resumableOutcome;
    }

    if (!resumableOutcome.canFallbackToLegacy || file.size > LEGACY_BASE64_UPLOAD_MAX_BYTES) {
      const friendlyErr =
        resumableOutcome.reason === 'UNSUPPORTED_ACTION'
          ? 'העלאת סרטונים מעל 15MB דורשת עדכון חד-פעמי של קוד שרת האחסון אצל מנהל המערכת.'
          : resumableOutcome.error;
      return {
        ok: false,
        url: '',
        usedDrive: false,
        error: friendlyErr
      };
    }
  }

  // Fallback for small files (<= 15MB) or legacy deployed Apps Script -> existing UPLOAD_IMAGE
  try {
    const rawDataUrl = await readBlobToDataUrl(file);
    const normalized = isVid ? normalizeVideoDataUrl(rawDataUrl) : rawDataUrl;
    return uploadMediaToGoogleDriveDetailed(normalized, {
      system: meta?.system,
      testCaseId: meta?.testCaseId,
      onProgress: meta?.onProgress
    });
  } catch (err: any) {
    return {
      ok: false,
      url: '',
      usedDrive: false,
      error: err?.message || 'שגיאה בקריאת הקובץ להעלאה'
    };
  }
}

const inFlightCloudMediaFetches = new Map<string, Promise<CloudMediaFetchResult>>();
const inFlightProgressListeners = new Map<string, Set<(p: CloudMediaFetchProgress) => void>>();

function notifyFetchProgress(fileId: string, progress: CloudMediaFetchProgress) {
  const listeners = inFlightProgressListeners.get(fileId);
  if (!listeners) return;
  for (const fn of listeners) {
    try {
      fn(progress);
    } catch {
      // ignore listener errors
    }
  }
}

async function fetchMediaBlobInChunks(
  scriptUrl: string,
  fileId: string,
  options: {
    system?: string;
    expectedTotalSize?: number;
    expectedMimeType?: string;
    chunkSizeBytes?: number;
    fetchImpl: typeof fetch;
    onProgress: (p: CloudMediaFetchProgress) => void;
  }
): Promise<CloudMediaFetchResult> {
  const chunkSize = options.chunkSizeBytes || MEDIA_DOWNLOAD_CHUNK_BYTES;
  const parts: BlobPart[] = [];
  let nextStart = 0;
  let totalSize = options.expectedTotalSize || 0;
  let mimeType = (options.expectedMimeType || 'video/mp4').split(';')[0].trim() || 'video/mp4';
  let loadedBytes = 0;
  const MAX_ITERATIONS = 40; // Safety ceiling (40 * 6MB = 240MB > 150MB)

  for (let step = 0; step < MAX_ITERATIONS; step++) {
    const reqEnd = totalSize > 0 ? Math.min(totalSize - 1, nextStart + chunkSize - 1) : nextStart + chunkSize - 1;
    const reqBody = await buildGoogleDriveRequestBodyAsync('GET_MEDIA_CHUNK', {
      fileId,
      start: nextStart,
      end: reqEnd,
      ...(options.system ? { system: options.system } : {})
    });

    const res = await options.fetchImpl(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(reqBody),
      redirect: 'follow'
    });

    if (!res.ok) {
      return { ok: false, reason: 'ERROR', error: `שגיאת טעינה (${res.status})` };
    }

    const json = (await res.json()) as {
      ok?: boolean;
      base64?: string;
      mimeType?: string;
      totalSize?: number;
      start?: number;
      end?: number;
      chunkBytes?: number;
      code?: string;
      error?: string;
    };

    if (!json || !json.ok || typeof json.base64 !== 'string' || json.base64.length === 0) {
      const errText = String(json?.error || '');
      if (/unknown action/i.test(errText)) {
        return { ok: false, reason: 'UNSUPPORTED_ACTION', error: errText };
      }
      if (json?.code === 'TOO_LARGE') {
        return { ok: false, reason: 'TOO_LARGE', error: 'הקובץ גדול מהמגבלה להזרמה ישירה' };
      }
      if (/forbidden|unauthorized/i.test(errText)) {
        return { ok: false, reason: 'FORBIDDEN', error: 'אין הרשאה לצפייה בקובץ זה' };
      }
      return { ok: false, reason: 'ERROR', error: 'לא ניתן לטעון את הסרטון כרגע' };
    }

    const chunkBytesArr = base64ToUint8Array(json.base64);
    if (chunkBytesArr.length === 0) {
      return { ok: false, reason: 'ERROR', error: 'התקבלה חתיכת מדיה ריקה' };
    }

    if (typeof json.totalSize === 'number' && json.totalSize > 0) {
      totalSize = json.totalSize;
    }
    if (typeof json.mimeType === 'string' && json.mimeType.trim()) {
      mimeType = json.mimeType.split(';')[0].trim() || mimeType;
    }

    parts.push(chunkBytesArr);
    loadedBytes += chunkBytesArr.length;
    const effectiveTotal = Math.max(totalSize, loadedBytes);
    const pct = Math.min(99, Math.max(1, Math.round((loadedBytes / effectiveTotal) * 100)));
    options.onProgress({
      percent: pct,
      loadedBytes,
      totalBytes: effectiveTotal
    });

    nextStart =
      typeof json.end === 'number' && json.end >= nextStart
        ? json.end + 1
        : nextStart + chunkBytesArr.length;

    if (totalSize > 0 && nextStart >= totalSize) {
      break;
    }
    if (totalSize === 0 && chunkBytesArr.length < chunkSize) {
      break;
    }
  }

  const blob = new Blob(parts, { type: mimeType });
  if (blob.size <= 0) {
    return { ok: false, reason: 'ERROR', error: 'לא ניתן להרכיב את הסרטון' };
  }

  void saveMediaBlobToCache(fileId, blob, mimeType);
  options.onProgress({
    percent: 100,
    loadedBytes: blob.size,
    totalBytes: blob.size
  });

  return {
    ok: true,
    blob,
    mimeType,
    fromCache: false
  };
}

/**
 * שולף סרטון/מדיה באיכות מקורית 100%:
 * 1) קאש IndexedDB / RAM מקומי (0ms)
 * 2) קבצים קטנים (<= 15MB) בקריאה אחת דרך GET_MEDIA
 * 3) סרטונים גדולים (עד 150MB) במשיכה אוטומטית בחתיכות דרך GET_MEDIA_CHUNK עם דיווח התקדמות בזמן אמת
 */
export async function fetchMediaBlobFromCloud(
  fileId: string,
  options?: {
    system?: string;
    bypassCache?: boolean;
    onProgress?: (progress: CloudMediaFetchProgress) => void;
    scriptUrlOverride?: string;
    chunkSizeBytes?: number;
    fetchImpl?: typeof fetch;
  }
): Promise<CloudMediaFetchResult> {
  const cleanId = typeof fileId === 'string' ? fileId.trim() : '';
  if (!isValidDriveFileId(cleanId)) {
    return { ok: false, reason: 'ERROR', error: 'מזהה קובץ לא תקין' };
  }

  // 1. Instant local cache hit (0ms, zero network!)
  if (!options?.bypassCache) {
    const cached = await loadMediaBlobFromCache(cleanId);
    if (cached && cached.blob && cached.blob.size > 0) {
      options?.onProgress?.({
        percent: 100,
        loadedBytes: cached.blob.size,
        totalBytes: cached.blob.size
      });
      return {
        ok: true,
        blob: cached.blob,
        mimeType: cached.mimeType,
        fromCache: true
      };
    }
  }

  const scriptUrl = options?.scriptUrlOverride || getSavedGoogleDriveUrl();
  if (!scriptUrl) {
    return { ok: false, reason: 'NOT_CONNECTED', error: 'שירות האחסון אינו מחובר כרגע' };
  }

  // Register progress listener so deduplicated concurrent callers also get live updates
  if (options?.onProgress) {
    let set = inFlightProgressListeners.get(cleanId);
    if (!set) {
      set = new Set();
      inFlightProgressListeners.set(cleanId, set);
    }
    set.add(options.onProgress);
  }

  // 2. Deduplicate concurrent requests for the same fileId
  const existing = inFlightCloudMediaFetches.get(cleanId);
  if (existing && !options?.bypassCache) {
    return existing;
  }

  const fetcher = options?.fetchImpl || fetch;

  const fetchPromise: Promise<CloudMediaFetchResult> = (async () => {
    try {
      const reqBody = await buildGoogleDriveRequestBodyAsync('GET_MEDIA', {
        fileId: cleanId,
        ...(options?.system ? { system: options.system } : {})
      });
      const res = await fetcher(scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(reqBody),
        redirect: 'follow'
      });

      if (!res.ok) {
        return {
          ok: false,
          reason: 'ERROR',
          error: `שגיאת טעינה (${res.status})`
        };
      }

      const json = (await res.json()) as {
        ok?: boolean;
        base64?: string;
        mimeType?: string;
        totalSize?: number;
        code?: string;
        error?: string;
      };

      if (json && json.ok && typeof json.base64 === 'string' && json.base64.length > 0) {
        const mimeType = (json.mimeType || 'video/mp4').split(';')[0].trim() || 'video/mp4';
        const blob = base64ToMediaBlob(json.base64, mimeType);
        void saveMediaBlobToCache(cleanId, blob, mimeType);
        notifyFetchProgress(cleanId, {
          percent: 100,
          loadedBytes: blob.size,
          totalBytes: blob.size
        });
        return {
          ok: true,
          blob,
          mimeType,
          fromCache: false
        };
      }

      // Large video (>15MB): seamlessly pull in ~6MB chunks via GET_MEDIA_CHUNK!
      if (json?.code === 'USE_CHUNKED' || json?.code === 'TOO_LARGE') {
        const chunkedResult = await fetchMediaBlobInChunks(scriptUrl, cleanId, {
          system: options?.system,
          expectedTotalSize: typeof json.totalSize === 'number' ? json.totalSize : undefined,
          expectedMimeType: typeof json.mimeType === 'string' ? json.mimeType : undefined,
          chunkSizeBytes: options?.chunkSizeBytes,
          fetchImpl: fetcher,
          onProgress: (p) => notifyFetchProgress(cleanId, p)
        });
        if (chunkedResult.ok) {
          return chunkedResult;
        }
        if (json.code === 'TOO_LARGE' && chunkedResult.reason === 'UNSUPPORTED_ACTION') {
          return { ok: false, reason: 'TOO_LARGE', error: 'הקובץ גדול מהמגבלה להזרמה ישירה' };
        }
        return chunkedResult;
      }

      const errText = String(json?.error || '');
      if (/unknown action/i.test(errText)) {
        return { ok: false, reason: 'UNSUPPORTED_ACTION', error: errText };
      }
      if (/forbidden|unauthorized/i.test(errText)) {
        return { ok: false, reason: 'FORBIDDEN', error: 'אין הרשאה לצפייה בקובץ זה' };
      }

      return { ok: false, reason: 'ERROR', error: 'לא ניתן לטעון את הסרטון כרגע' };
    } catch {
      return { ok: false, reason: 'ERROR', error: 'שגיאת תקשורת בעת טעינת הסרטון' };
    } finally {
      inFlightCloudMediaFetches.delete(cleanId);
      inFlightProgressListeners.delete(cleanId);
    }
  })();

  inFlightCloudMediaFetches.set(cleanId, fetchPromise);
  return fetchPromise;
}

/**
 * שומר גיבוי אוטומטי ברקע של מסד הנתונים לתיקיית ה-Google Drive
 */
export function saveAutoBackupToGoogleDrive(payload: unknown) {
  const scriptUrl = getSavedGoogleDriveUrl();
  if (!scriptUrl) return;

  buildGoogleDriveRequestBodyAsync('SAVE_BACKUP', { payload })
    .then((reqBody) =>
      fetch(scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(reqBody),
        redirect: 'follow'
      })
    )
    .catch(() => {});
}
