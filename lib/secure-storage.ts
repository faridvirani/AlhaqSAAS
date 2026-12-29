"use client";

import { getBlob, ref } from "firebase/storage";
import { httpsCallable } from "firebase/functions";
import { auth, functions, storage } from "@/lib/firebase";

const privateFolders = new Set([
  "admission-photos",
  "admission-documents",
  "hr-photos",
  "hr-documents",
  "policy-documents",
]);

const refreshedClaims = new Map<string, Promise<void>>();
const requestedMigrations = new Map<string, Promise<void>>();

export function getPrivateStoragePath(value?: string | null) {
  const source = value?.trim();
  if (!source) return null;

  if (source.startsWith("gs://")) {
    const withoutBucket = source.slice(5).split("/").slice(1).join("/");
    return privateFolders.has(withoutBucket.split("/")[0]) ? withoutBucket : null;
  }

  if (!/^https?:\/\//i.test(source)) {
    return privateFolders.has(source.split("/")[0]) ? source : null;
  }

  try {
    const url = new URL(source);
    if (url.hostname !== "firebasestorage.googleapis.com") return null;
    const match = url.pathname.match(/^\/v0\/b\/[^/]+\/o\/(.+)$/);
    if (!match) return null;
    const path = decodeURIComponent(match[1]);
    return privateFolders.has(path.split("/")[0]) ? path : null;
  } catch {
    return null;
  }
}

export function normalizePrivateStorageReference(value?: string | null) {
  return getPrivateStoragePath(value) || value || "";
}

async function ensureStorageClaims(uid: string) {
  let pending = refreshedClaims.get(uid);
  if (!pending) {
    pending = (async () => {
      if (!auth?.currentUser || auth.currentUser.uid !== uid || !functions) {
        throw new Error("Sign in to view this photo.");
      }
      const refreshClaims = httpsCallable(functions, "refreshStorageClaims");
      await refreshClaims();
      await auth.currentUser.getIdToken(true);
    })();
    refreshedClaims.set(uid, pending);
    pending.catch(() => refreshedClaims.delete(uid));
  }
  await pending;
}

export async function getPrivateStorageObjectUrl(value: string) {
  const path = getPrivateStoragePath(value);
  if (!path) return value;
  const user = auth?.currentUser;
  if (!user || !storage) return "";
  await ensureStorageClaims(user.uid);
  const blob = await getBlob(ref(storage, path));
  return URL.createObjectURL(blob);
}

export async function downloadPrivateStorageObject(value: string, fileName: string) {
  const path = getPrivateStoragePath(value);
  if (!path) {
    window.open(value, "_blank", "noopener,noreferrer");
    return;
  }
  const user = auth?.currentUser;
  if (!user || !storage) throw new Error("Sign in to download this file.");
  await ensureStorageClaims(user.uid);
  const blob = await getBlob(ref(storage, path));
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export async function openPrivateStorageObject(value: string) {
  const url = await getPrivateStorageObjectUrl(value);
  if (url) window.open(url, "_blank", "noopener,noreferrer");
}

export function requestPrivateStorageMigration(uid: string) {
  let pending = requestedMigrations.get(uid);
  if (!pending && functions) {
    const migrate = httpsCallable(functions, "migratePrivateStoragePaths");
    pending = migrate().then(() => undefined);
    requestedMigrations.set(uid, pending);
    pending.catch(() => requestedMigrations.delete(uid));
  }
  return pending || Promise.resolve();
}
