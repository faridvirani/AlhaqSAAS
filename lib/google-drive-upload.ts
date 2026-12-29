"use client";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const DRIVE_FOLDER_NAME = "REC HR Photos";

type GoogleTokenResponse = {
  access_token?: string;
  error?: string;
  error_description?: string;
};

type GoogleTokenClient = {
  requestAccessToken: (options?: { prompt?: string }) => void;
};

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (options: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (error: { type?: string }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

export function createDriveTokenClient(
  clientId: string,
  callback: (response: GoogleTokenResponse) => void,
  onPopupError: (message: string) => void,
) {
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) return null;
  return oauth2.initTokenClient({
    client_id: clientId,
    scope: DRIVE_SCOPE,
    callback,
    error_callback: (error) =>
      onPopupError(
        error.type === "popup_closed"
          ? "Google Drive connection was cancelled."
          : "Google Drive sign-in could not open. Please allow pop-ups and try again.",
      ),
  });
}

async function driveRequest(
  url: string,
  accessToken: string,
  init: RequestInit = {},
) {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.headers || {}),
    },
  });
  if (!response.ok) {
    if (response.status === 401)
      throw new Error(
        "Google Drive session expired. Select the photo again to reconnect.",
      );
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Google Drive upload failed (${response.status}). ${detail.slice(0, 180)}`,
    );
  }
  return response;
}

async function getOrCreateFolder(accessToken: string) {
  const query = encodeURIComponent(
    `mimeType='application/vnd.google-apps.folder' and name='${DRIVE_FOLDER_NAME}' and trashed=false`,
  );
  const search = await driveRequest(
    `https://www.googleapis.com/drive/v3/files?q=${query}&spaces=drive&fields=files(id,name)&pageSize=10`,
    accessToken,
  );
  const result = (await search.json()) as { files?: { id: string }[] };
  if (result.files?.[0]?.id) return result.files[0].id;

  const created = await driveRequest(
    "https://www.googleapis.com/drive/v3/files?fields=id",
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: DRIVE_FOLDER_NAME,
        mimeType: "application/vnd.google-apps.folder",
      }),
    },
  );
  const folder = (await created.json()) as { id: string };
  return folder.id;
}

export async function compressHrPhoto(file: File) {
  if (!file.type.startsWith("image/"))
    throw new Error(
      "Please select a JPG, PNG, WebP, HEIC, or another image file.",
    );
  if (file.size > 15 * 1024 * 1024)
    throw new Error("The selected photo is larger than 15 MB.");

  const bitmap = await createImageBitmap(file);
  const maximum = 1200;
  const scale = Math.min(1, maximum / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser could not prepare the photo.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.82),
  );
  if (!blob) throw new Error("This browser could not compress the photo.");
  return blob;
}

export async function uploadHrPhotoToDrive({
  file,
  accessToken,
  fileName,
}: {
  file: File;
  accessToken: string;
  fileName: string;
}) {
  const folderId = await getOrCreateFolder(accessToken);
  const compressed = await compressHrPhoto(file);
  const multipart = new FormData();
  multipart.append(
    "metadata",
    new Blob(
      [
        JSON.stringify({
          name: `${fileName}.webp`,
          parents: [folderId],
          description: "REC HR registration profile photo",
        }),
      ],
      { type: "application/json" },
    ),
  );
  multipart.append("file", compressed, `${fileName}.webp`);

  const uploaded = await driveRequest(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
    accessToken,
    { method: "POST", body: multipart },
  );
  const result = (await uploaded.json()) as {
    id: string;
    webViewLink?: string;
  };

  await driveRequest(
    `https://www.googleapis.com/drive/v3/files/${result.id}/permissions`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "anyone", role: "reader" }),
    },
  );

  return {
    url:
      result.webViewLink ||
      `https://drive.google.com/file/d/${result.id}/view?usp=sharing`,
    thumbnailUrl: `https://drive.google.com/thumbnail?id=${result.id}&sz=w1000`,
    size: compressed.size,
  };
}
