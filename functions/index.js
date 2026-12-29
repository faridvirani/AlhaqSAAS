const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onValueWritten } = require("firebase-functions/v2/database");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getDatabase } = require("firebase-admin/database");
const { getStorage } = require("firebase-admin/storage");

initializeApp();

function portfolioPermission(profile, section) {
  const rights = profile?.accessRights || {};
  const permission = rights.portfolioPermissions?.[section];
  return Boolean(profile?.lead || rights.allReadOnly || rights.portfolios?.[section] === true || permission === "read" || permission === "write");
}

function canWritePortfolio(profile, section) {
  const rights = profile?.accessRights || {};
  const permission = rights.portfolioPermissions?.[section];
  return Boolean(profile?.lead || (!rights.allReadOnly && (permission === "write" || (permission === undefined && rights.portfolios?.[section] === true))));
}

function storageClaims(profile) {
  const rights = profile?.accessRights || {};
  const broadRead = Boolean(profile?.lead || rights.allReadOnly);
  const canReadAcademic = broadRead || rights.academic === true;
  const canReadAccess = broadRead || portfolioPermission(profile, "access");
  const canReadMis = broadRead || portfolioPermission(profile, "mis");
  const canReadLibrary = broadRead || portfolioPermission(profile, "library");
  return {
    recStoragePolicyRead: Boolean(profile),
    recStorageAdmissionPhotoRead: Boolean(canReadMis || canReadAcademic || canReadAccess),
    recStorageStaffPhotoRead: Boolean(canReadMis || canReadAcademic || canReadAccess || canReadLibrary),
    recStorageDocumentsRead: Boolean(canReadMis),
    recStorageRegistrationWrite: canWritePortfolio(profile, "mis"),
  };
}

async function writeStorageClaims(uid, profile) {
  const user = await getAuth().getUser(uid);
  const currentClaims = user.customClaims || {};
  const nextClaims = { ...currentClaims, ...storageClaims(profile) };
  await getAuth().setCustomUserClaims(uid, nextClaims);
}

exports.refreshStorageClaims = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const profileSnapshot = await getDatabase().ref(`userProfiles/${request.auth.uid}`).once("value");
  const profile = profileSnapshot.val();
  if (!profile) throw new HttpsError("permission-denied", "An REC user profile is required.");
  await writeStorageClaims(request.auth.uid, profile);
  return { success: true };
});

exports.syncStorageClaims = onValueWritten("/userProfiles/{uid}", async (event) => {
  const profile = event.data.after.exists() ? event.data.after.val() : null;
  await writeStorageClaims(event.params.uid, profile);
});

function privateStoragePath(value, bucketName) {
  if (typeof value !== "string" || !value.startsWith("https://firebasestorage.googleapis.com/")) return null;
  try {
    const url = new URL(value);
    const match = url.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
    if (!match || decodeURIComponent(match[1]) !== bucketName) return null;
    const path = decodeURIComponent(match[2]);
    return /^(admission-photos|admission-documents|hr-photos|hr-documents)\//.test(path) ? path : null;
  } catch {
    return null;
  }
}

function findStoredDownloadUrls(value, bucketName, parts = [], output = []) {
  if (typeof value === "string") {
    const path = privateStoragePath(value, bucketName);
    if (path && parts.length) output.push([parts.join("/"), path]);
    return output;
  }
  if (!value || typeof value !== "object") return output;
  for (const [key, child] of Object.entries(value)) findStoredDownloadUrls(child, bucketName, [...parts, key], output);
  return output;
}

async function removeDownloadTokens(bucket) {
  let removed = 0;
  const prefixes = ["admission-photos/", "admission-documents/", "hr-photos/", "hr-documents/"];
  for (const prefix of prefixes) {
    let pageToken;
    do {
      const [files, nextQuery] = await bucket.getFiles({ prefix, autoPaginate: false, pageToken, maxResults: 500 });
      pageToken = nextQuery?.pageToken;
      for (let index = 0; index < files.length; index += 20) {
        await Promise.all(files.slice(index, index + 20).map(async (file) => {
          const [metadata] = await file.getMetadata();
          if (!metadata.metadata?.firebaseStorageDownloadTokens) return;
          await file.setMetadata({ metadata: { ...metadata.metadata, firebaseStorageDownloadTokens: null } });
          removed += 1;
        }));
      }
    } while (pageToken);
  }
  return removed;
}

async function ensurePrivatePhotoCors(bucket) {
  const origins = [
    "https://alhaqrec.web.app",
    "https://alhaqrec.firebaseapp.com",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://172.25.32.1:3000",
    "http://192.168.100.3:3000",
  ];
  const [metadata] = await bucket.getMetadata();
  const current = Array.isArray(metadata.cors) ? metadata.cors : [];
  if (current.some((entry) => origins.every((origin) => entry.origin?.includes(origin)) && entry.method?.includes("GET"))) return;
  const rule = {
    origin: origins,
    method: ["GET", "HEAD"],
    responseHeader: ["Authorization", "Content-Type", "X-Firebase-GMPID", "X-Goog-Hash"],
    maxAgeSeconds: 3600,
  };
  await bucket.setCorsConfiguration([...current, rule]);
}

exports.migratePrivateStoragePaths = onCall({ timeoutSeconds: 540, memory: "1GiB", maxInstances: 1 }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const database = getDatabase();
  const profileSnapshot = await database.ref(`userProfiles/${request.auth.uid}`).once("value");
  const profile = profileSnapshot.val();
  if (!profile?.lead) throw new HttpsError("permission-denied", "Only a Lead can run the one-time photo security migration.");
  await writeStorageClaims(request.auth.uid, profile);

  const bucket = getStorage().bucket();
  await ensurePrivatePhotoCors(bucket);

  const migrationRef = database.ref("securityMigrations/privateStoragePathsV1");
  const current = (await migrationRef.once("value")).val();
  if (current?.status === "complete") return { success: true, alreadyComplete: true, referencesUpdated: current.referencesUpdated || 0, tokensRevoked: current.tokensRevoked || 0 };
  if (current?.status === "running" && Date.now() - Number(current.startedAt || 0) < 30 * 60 * 1000)
    throw new HttpsError("aborted", "The photo security migration is already running.");
  await migrationRef.set({ status: "running", startedAt: Date.now(), startedBy: request.auth.uid });

  try {
    const rootSnapshot = await database.ref().once("value");
    const changes = findStoredDownloadUrls(rootSnapshot.val(), bucket.name);
    for (let index = 0; index < changes.length; index += 500) {
      const batch = {};
      for (const [path, objectPath] of changes.slice(index, index + 500)) batch[path] = objectPath;
      await database.ref().update(batch);
    }
    const tokensRevoked = await removeDownloadTokens(bucket);
    await migrationRef.set({ status: "complete", completedAt: Date.now(), completedBy: request.auth.uid, referencesUpdated: changes.length, tokensRevoked });
    return { success: true, referencesUpdated: changes.length, tokensRevoked };
  } catch (error) {
    await migrationRef.set({ status: "failed", failedAt: Date.now(), failedBy: request.auth.uid, error: String(error?.message || error).slice(0, 500) });
    throw new HttpsError("internal", "The photo security migration did not finish. It can be safely retried.");
  }
});

exports.setUserPassword = onCall(async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Sign in required.");
  const { targetUid, password } = request.data || {};
  if (typeof targetUid !== "string" || typeof password !== "string" || password.length < 6)
    throw new HttpsError("invalid-argument", "A valid user and password of at least 6 characters are required.");
  const leadSnapshot = await getDatabase().ref(`people`).orderByChild("authUid").equalTo(request.auth.uid).once("value");
  const lead = Object.values(leadSnapshot.val() || {})[0];
  if (!lead || lead.lead !== true) throw new HttpsError("permission-denied", "Only Leads can change user passwords.");
  try { await getAuth().updateUser(targetUid, { password }); return { success: true }; }
  catch (error) { throw new HttpsError("internal", error.message || "Unable to change password."); }
});
