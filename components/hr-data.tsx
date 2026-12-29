"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  ArrowUpDown,
  Camera,
  Check,
  ChevronDown,
  Download,
  Eye,
  ImagePlus,
  Link2,
  Loader2,
  Pencil,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  defaultAdmissionBuildings,
  defaultAdmissionNationalities,
  defaultRecQualifications,
  defaultSecularQualifications,
  DeletedHrRecord,
  HrRecord,
  MisDataSettings,
  normalizeHrCategories,
} from "@/lib/data";
import {
  compressHrPhoto,
  deleteFirebaseUpload,
  uploadHrPhotoToFirebase,
} from "@/lib/firebase-storage-upload";
import {
  archiveAndDeleteHrRecord,
  permanentlyDeleteHrRecord,
  restoreDeletedHrRecord,
  saveHrRecord,
  subscribeAdmissionData,
  subscribeDeletedHrRecords,
  subscribeHrRecords,
} from "@/lib/realtime-data";
import {
  hasPortfolioWriteAccess,
  useCurrentPerson,
} from "@/lib/use-current-person";
import { Badge, Empty } from "./ui";
import { SecureImage } from "@/components/secure-image";
import { normalizePrivateStorageReference, openPrivateStorageObject } from "@/lib/secure-storage";
const categories = [
  "Management",
  "Teacher",
  "Portfolio",
  "AVD",
  "Library",
  "MIS",
  "Access",
  "PPEP",
  "RITUAL",
  "WAEZ",
  "Admin",
  "Worker",
];
const categoryParts = (value?: string) =>
  String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
const hasCategory = (record: HrRecord, category: string) =>
  categoryParts(record.category).some(
    (item) => item.toLowerCase() === category.toLowerCase(),
  );
const csvCell = (value: unknown) =>
  `"${String(value ?? "").replace(/"/g, '""')}"`;
type HrImportChange = {
  type: "add" | "update" | "remove";
  record?: HrRecord;
  data?: Omit<HrRecord, "id" | "createdAt" | "createdByUid">;
  changes?: string[];
};
const formatCnic = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 13);
  return [digits.slice(0, 5), digits.slice(5, 12), digits.slice(12)]
    .filter(Boolean)
    .join("-");
};
const normalizeCnic = (value: string) => value.replace(/\D/g, "");
const calculateAge = (dateOfBirth: string) => {
  if (!dateOfBirth) return "";
  const birthDate = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(birthDate.getTime())) return "";
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const birthdayPending =
    today.getMonth() < birthDate.getMonth() ||
    (today.getMonth() === birthDate.getMonth() &&
      today.getDate() < birthDate.getDate());
  if (birthdayPending) age -= 1;
  return age >= 0 ? String(age) : "";
};

function getPhotoDisplayUrl(sourceUrl?: string) {
  const driveMatch = sourceUrl?.match(/(?:[?&]id=|\/d\/)([-\w]{10,})/);
  return driveMatch
    ? `https://drive.google.com/thumbnail?id=${driveMatch[1]}&sz=w1000`
    : sourceUrl;
}

function getHrPhotoUrl(record: HrRecord) {
  const sourceUrl = [record.photoUrl]
    .map((url) => url?.trim())
    .find((url) => url && !/^(?:-|_+|\.+)$/.test(url));
  return getPhotoDisplayUrl(sourceUrl);
}

function HrAvatar({
  record,
  large = false,
}: {
  record: HrRecord;
  large?: boolean;
}) {
  const initials =
    `${record.firstName?.[0] || ""}${record.surname?.[0] || ""}` || "?";
  const photoUrl = getHrPhotoUrl(record);
  const size = large
    ? "h-20 w-20 text-xl sm:h-32 sm:w-32 sm:text-3xl"
    : "h-9 w-9 text-xs";

  return (
    <div
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 font-bold text-slate-500 ${size}`}
      aria-label={`${record.firstName} ${record.surname}`}
    >
      <span aria-hidden="true">{initials}</span>
      {photoUrl && (
        <SecureImage
          src={photoUrl}
          alt={`${record.firstName} ${record.surname}`}
          className="absolute inset-0 h-full w-full object-cover"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      )}
    </div>
  );
}

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index], next = text[index + 1];
    if (quoted && char === '"' && next === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') quoted = !quoted;
    else if (!quoted && char === ",") {
      row.push(cell);
      cell = "";
    } else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && next === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

export function HrData() {
  const { person, loading: accessLoading } = useCurrentPerson(),
    canWrite = hasPortfolioWriteAccess(person, "mis"),
    canLead = Boolean(person?.lead);
  const [tab, setTab] = useState<"create" | "list" | "deleted">("create"),
    [dataSettings, setDataSettings] = useState<MisDataSettings>({
      buildings: defaultAdmissionBuildings,
      locations: [],
      nationalities: defaultAdmissionNationalities,
      schools: [],
      schoolClasses: [],
      educationBoards: [],
      secularQualifications: defaultSecularQualifications,
      recQualifications: defaultRecQualifications,
      ageCriteria: [],
    }),
    [records, setRecords] = useState<HrRecord[]>([]),
    [deletedRecords, setDeletedRecords] = useState<DeletedHrRecord[]>([]),
    [q, setQ] = useState(""),
    [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
      "all",
    ),
    [categoryFilter, setCategoryFilter] = useState("all"),
    [openFilterMenu, setOpenFilterMenu] = useState<
      "status" | "category" | null
    >(null),
    [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [selected, setSelected] = useState<HrRecord | null>(null),
    [photoPreview, setPhotoPreview] = useState<string | null>(null),
    [photoUrl, setPhotoUrl] = useState(""),
    [photoThumbnail, setPhotoThumbnail] = useState(""),
    [photoUploadBusy, setPhotoUploadBusy] = useState(false),
    [photoUploadMessage, setPhotoUploadMessage] = useState(""),
    [documentUrl, setDocumentUrl] = useState(""),
    [documentThumbnail, setDocumentThumbnail] = useState(""),
    [documentBusy, setDocumentBusy] = useState(false),
    [documentMessage, setDocumentMessage] = useState(""),
    [age, setAge] = useState(""),
    [selectedCategories, setSelectedCategories] = useState<string[]>([]),
    [categoryMenuOpen, setCategoryMenuOpen] = useState(false),
    [importChanges, setImportChanges] = useState<HrImportChange[] | null>(null),
    [importBusy, setImportBusy] = useState(false),
    [editing, setEditing] = useState<HrRecord | null>(null),
    [deleting, setDeleting] = useState<HrRecord | null>(null),
    [permanentlyDeleting, setPermanentlyDeleting] =
      useState<DeletedHrRecord | null>(null);
  const [cameraTarget, setCameraTarget] = useState<"photo" | "document" | null>(null);
  const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
  const formRef = useRef<HTMLFormElement>(null);
  const filtersRef = useRef<HTMLDivElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const captureInputRef = useRef<HTMLInputElement>(null);
  const pendingPhotoRef = useRef<Blob | null>(null);
  const localPhotoPreviewRef = useRef("");
  const documentUploadInputRef = useRef<HTMLInputElement>(null);
  const documentCaptureInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const pendingDocumentRef = useRef<Blob | null>(null);
  const localDocumentPreviewRef = useRef("");
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraCanvasRef = useRef<HTMLCanvasElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  useEffect(() => subscribeHrRecords(setRecords, setError), []);
  useEffect(
    () => subscribeAdmissionData(({ settings }) => setDataSettings(settings), setError),
    [],
  );
  useEffect(() => {
    if (!canLead) return;
    return subscribeDeletedHrRecords(setDeletedRecords, setError);
  }, [canLead]);
  useEffect(() => {
    function closeFilterMenus(event: MouseEvent) {
      if (!filtersRef.current?.contains(event.target as Node)) {
        setOpenFilterMenu(null);
      }
    }
    document.addEventListener("mousedown", closeFilterMenus);
    return () => document.removeEventListener("mousedown", closeFilterMenus);
  }, []);
  useEffect(() => {
    if (!cameraTarget) return;
    let cancelled = false;
    void navigator.mediaDevices?.getUserMedia({ video: { facingMode: cameraFacing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then(async (stream) => {
        if (cancelled) return stream.getTracks().forEach((track) => track.stop());
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) { cameraVideoRef.current.srcObject = stream; await cameraVideoRef.current.play(); }
      })
      .catch(() => setError("Camera could not open. Please allow camera permission or use Upload."));
    return () => { cancelled = true; cameraStreamRef.current?.getTracks().forEach((track) => track.stop()); cameraStreamRef.current = null; };
  }, [cameraFacing, cameraTarget]);
  useEffect(() => {
    if (!selected && !deleting && !permanentlyDeleting && !photoPreview) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [selected, deleting, permanentlyDeleting, photoPreview]);
  useEffect(() => {
    if (!editing || tab !== "create" || !formRef.current) return;
    clearPendingPhoto();
    clearPendingDocument();
    setPhotoUrl(editing.photoUrl || "");
    setPhotoThumbnail("");
    setPhotoUploadMessage("");
    setDocumentUrl(editing.documentUrl || "");
    setDocumentThumbnail("");
    setDocumentMessage("");
    setAge(calculateAge(editing.dateOfBirth || ""));
    for (const [key, value] of Object.entries(editing)) {
      if (key === "category") continue;
      const field = formRef.current.elements.namedItem(key) as
        HTMLInputElement | HTMLSelectElement | null;
      if (field)
        field.value =
          key === "cnic"
            ? formatCnic(String(value || ""))
            : typeof value === "boolean"
              ? String(value)
              : String(value ?? "");
    }
    const selectedCategories = categoryParts(editing.category);
    setSelectedCategories(selectedCategories);
    formRef.current
      .querySelectorAll<HTMLInputElement>('input[name="category"]')
      .forEach((field) => {
        field.checked = selectedCategories.some(
          (category) => category.toLowerCase() === field.value.toLowerCase(),
        );
      });
  }, [editing, tab]);

  useEffect(() => () => {
    if (localPhotoPreviewRef.current)
      URL.revokeObjectURL(localPhotoPreviewRef.current);
    if (localDocumentPreviewRef.current)
      URL.revokeObjectURL(localDocumentPreviewRef.current);
  }, []);

  function clearPendingPhoto() {
    pendingPhotoRef.current = null;
    if (localPhotoPreviewRef.current) {
      URL.revokeObjectURL(localPhotoPreviewRef.current);
      localPhotoPreviewRef.current = "";
    }
  }

  function clearPendingDocument() {
    pendingDocumentRef.current = null;
    if (localDocumentPreviewRef.current) {
      URL.revokeObjectURL(localDocumentPreviewRef.current);
      localDocumentPreviewRef.current = "";
    }
  }

  function photoFileName() {
    const form = formRef.current;
    const value = (name: string) =>
      (
        form?.elements.namedItem(name) as HTMLInputElement | null
      )?.value.trim() || "";
    const identity = [value("cnic"), value("firstName"), value("surname")]
      .filter(Boolean)
      .join("-")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");
    return `HR-${identity || "Photo"}-${Date.now()}`;
  }

  async function selectPhoto(file?: File) {
    if (!file || photoUploadBusy) return;
    try {
      setError("");
      setPhotoUploadBusy(true);
      setPhotoUploadMessage("Compressing photo on this device...");
      const compressed = await compressHrPhoto(file);
      clearPendingPhoto();
      pendingPhotoRef.current = compressed;
      localPhotoPreviewRef.current = URL.createObjectURL(compressed);
      setPhotoUrl("");
      setPhotoThumbnail(localPhotoPreviewRef.current);
      setPhotoUploadMessage(
        `Photo ready (${Math.max(1, Math.round(compressed.size / 1024))} KB). It will upload only when you submit the form.`,
      );
    } catch (reason) {
      const message =
        reason instanceof Error
          ? reason.message
          : "Unable to prepare the photo.";
      setPhotoUploadMessage(message);
      setError(message);
    } finally {
      setPhotoUploadBusy(false);
      if (uploadInputRef.current) uploadInputRef.current.value = "";
      if (captureInputRef.current) captureInputRef.current.value = "";
    }
  }

  async function selectDocument(file?: File) {
    if (!file || documentBusy) return;
    try {
      setError("");
      setDocumentBusy(true);
      setDocumentMessage("Compressing NIC/B-Form image on this device...");
      const compressed = await compressHrPhoto(file);
      clearPendingDocument();
      pendingDocumentRef.current = compressed;
      localDocumentPreviewRef.current = URL.createObjectURL(compressed);
      setDocumentUrl("");
      setDocumentThumbnail(localDocumentPreviewRef.current);
      setDocumentMessage(
        `NIC/B-Form image ready (${Math.max(1, Math.round(compressed.size / 1024))} KB). It will upload only when you submit the form.`,
      );
    } catch (reason) {
      const message = reason instanceof Error
        ? reason.message
        : "Unable to prepare the NIC/B-Form image.";
      setDocumentMessage(message);
      setError(message);
    } finally {
      setDocumentBusy(false);
      if (documentUploadInputRef.current)
        documentUploadInputRef.current.value = "";
      if (documentCaptureInputRef.current)
        documentCaptureInputRef.current.value = "";
    }
  }
  function captureHrCamera() {
    const video = cameraVideoRef.current, canvas = cameraCanvasRef.current;
    if (!video || !canvas || !cameraTarget) return;
    canvas.width = video.videoWidth || 1920; canvas.height = video.videoHeight || 1080;
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => { if (!blob) return; const target = cameraTarget; setCameraTarget(null); const file = new File([blob], "camera.jpg", { type: "image/jpeg" }); void (target === "photo" ? selectPhoto(file) : selectDocument(file)); }, "image/jpeg", .95);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const selectedCategories = form
      .getAll("category")
      .map((value) => String(value).trim())
      .filter(Boolean);
    if (!selectedCategories.length) {
      setError("Select at least one category.");
      return;
    }
    if (!String(form.get("surname") || "").trim()) {
      setError("Surname is required.");
      return;
    }
    if (!String(form.get("fatherName") || "").trim()) {
      setError("Father name is required.");
      return;
    }
    try {
      setBusy(true);
      setError("");
      let savedPhotoUrl = normalizePrivateStorageReference(String(form.get("photoUrl")).trim());
      let savedDocumentUrl = normalizePrivateStorageReference(documentUrl.trim());
      const previousPhotoUrl = normalizePrivateStorageReference(editing?.photoUrl?.trim());
      const previousDocumentUrl = normalizePrivateStorageReference(editing?.documentUrl?.trim());
      if (pendingPhotoRef.current) {
        setPhotoUploadBusy(true);
        setPhotoUploadMessage("Uploading compressed photo...");
        const uploaded = await uploadHrPhotoToFirebase({
          file: pendingPhotoRef.current,
          fileName: photoFileName(),
        });
        savedPhotoUrl = uploaded.path;
        clearPendingPhoto();
        setPhotoUrl(uploaded.path);
        setPhotoThumbnail(uploaded.path);
        setPhotoUploadMessage(
          `Photo uploaded (${Math.max(1, Math.round(uploaded.size / 1024))} KB).`,
        );
      }
      if (pendingDocumentRef.current) {
        setDocumentBusy(true);
        setDocumentMessage("Uploading compressed NIC/B-Form image...");
        const uploadedDocument = await uploadHrPhotoToFirebase({
          file: pendingDocumentRef.current,
          fileName: photoFileName().replace(/^HR-/, "NIC-"),
          folder: "hr-documents",
        });
        savedDocumentUrl = uploadedDocument.path;
        clearPendingDocument();
        setDocumentUrl(uploadedDocument.path);
        setDocumentThumbnail(uploadedDocument.path);
        setDocumentMessage(
          `NIC/B-Form image uploaded (${Math.max(1, Math.round(uploadedDocument.size / 1024))} KB).`,
        );
      }
      await saveHrRecord(
        {
          category: selectedCategories.join(", "),
          firstName: String(form.get("firstName")).trim(),
          fatherName: String(form.get("fatherName")).trim(),
          motherName: String(form.get("motherName")).trim(),
          surname: String(form.get("surname")).trim(),
          cnic: formatCnic(String(form.get("cnic"))),
          dateOfBirth: String(form.get("dateOfBirth")),
          contactNumber: String(form.get("contactNumber")).trim(),
          email: String(form.get("email")).trim(),
          nationality: String(form.get("nationality")).trim(),
          building: String(form.get("building")).trim(),
          flatNumber: String(form.get("flatNumber")).trim(),
          occupation: String(form.get("occupation")).trim(),
          attendedSchool: String(form.get("attendedSchool")),
          qualification: String(form.get("qualification")).trim(),
          lastRecQualification: String(form.get("lastRecQualification")).trim(),
          recQualification: String(form.get("recQualification")).trim(),
          gender: String(form.get("gender")),
          schoolReason: String(form.get("schoolReason")).trim(),
          professionalExperience: String(
            form.get("professionalExperience"),
          ).trim(),
          documentUrl: savedDocumentUrl,
          photoUrl: savedPhotoUrl,
          irn: String(form.get("irn")).trim(),
          previousRec: String(form.get("previousRec")).trim(),
          active: String(form.get("active")) === "true",
        },
        editing?.id,
      );
      const oldUrls = [previousPhotoUrl, previousDocumentUrl].filter(
        (url) => url && ![savedPhotoUrl, savedDocumentUrl].includes(url),
      );
      await Promise.allSettled(oldUrls.map((url) => deleteFirebaseUpload(url)));
      formElement.reset();
      clearPendingPhoto();
      clearPendingDocument();
      setPhotoUrl("");
      setPhotoThumbnail("");
      setPhotoUploadMessage("");
      setDocumentUrl("");
      setDocumentThumbnail("");
      setDocumentMessage("");
      setAge("");
      setSelectedCategories([]);
      setCategoryMenuOpen(false);
      setSuccess(
        editing
          ? "Registration record updated successfully."
          : "Registration record saved successfully.",
      );
      setEditing(null);
      setTab("list");
    } catch (reason) {
      let message = reason instanceof Error
        ? reason.message
        : "Unable to save registration record.";
      if (message.includes("storage/unauthorized"))
        message = "Photo upload was blocked. Please sign in again or contact the REC administrator.";
      else if (message.includes("storage/quota-exceeded"))
        message = "Firebase Storage quota has been exceeded. Uploads are paused to prevent unexpected charges.";
      else if (message.includes("storage/retry-limit-exceeded"))
        message = "Photo upload could not finish. Check the internet connection and try again.";
      else if (message.includes("storage/bucket-not-found"))
        message = "Firebase Storage is not active yet. Please contact the REC administrator.";
      setPhotoUploadMessage(message);
      setError(message);
    } finally {
      setBusy(false);
      setPhotoUploadBusy(false);
      setDocumentBusy(false);
    }
  }
  const recordCount = records.length;
  const activeCount = records.filter((record) => record.active).length;
  const inactiveCount = records.length - activeCount;
  const filtered = records.filter((record) => {
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && record.active) ||
      (statusFilter === "inactive" && !record.active);
    const matchesCategory =
      categoryFilter === "all" || hasCategory(record, categoryFilter);
    const matchesSearch =
      `${record.firstName} ${record.fatherName} ${record.surname} ${record.category} ${record.cnic} ${record.building} ${record.flatNumber} ${record.active ? "A" : "N/A"}`
        .toLowerCase()
        .includes(q.toLowerCase());
    return matchesStatus && matchesCategory && matchesSearch;
  });
  filtered.sort((left, right) => {
    const leftName = `${left.firstName} ${left.surname}`.trim();
    const rightName = `${right.firstName} ${right.surname}`.trim();
    const comparison = leftName.localeCompare(rightName, undefined, {
      sensitivity: "base",
    });
    return sortDirection === "asc" ? comparison : -comparison;
  });
  function downloadHrData() {
    const columns: [string, (record: HrRecord) => unknown][] = [
      ["Record ID", (record) => record.id],
      ["Category", (record) => record.category],
      ["First Name", (record) => record.firstName],
      ["Surname", (record) => record.surname],
      ["Father Name", (record) => record.fatherName],
      ["Mother Name", (record) => record.motherName],
      ["CNIC / B-Form", (record) => record.cnic],
      ["Date of Birth", (record) => record.dateOfBirth],
      ["Age", (record) => calculateAge(record.dateOfBirth)],
      ["Contact Number", (record) => record.contactNumber],
      ["Email", (record) => record.email],
      ["Nationality", (record) => record.nationality],
      ["Building / Address", (record) => record.building],
      ["Flat Number", (record) => record.flatNumber],
      ["Occupation", (record) => record.occupation],
      ["School", (record) => record.attendedSchool],
      ["Qualification", (record) => record.qualification],
      ["Last REC", (record) => record.lastRecQualification],
      ["REC Qualification", (record) => record.recQualification],
      ["Gender", (record) => record.gender],
      ["School Reason", (record) => record.schoolReason],
      ["Professional Experience", (record) => record.professionalExperience],
      ["NIC / B-Form Link", (record) => record.documentUrl],
      ["Photo Link", (record) => record.photoUrl],
      ["REC IRN Number", (record) => record.irn],
      ["Previous REC", (record) => record.previousRec],
      ["Status", (record) => (record.active ? "A" : "N/A")],
      ["Created At", (record) =>
        record.createdAt
          ? new Date(record.createdAt).toLocaleString("en-PK", {
              timeZone: "Asia/Karachi",
            })
          : ""],
      ["Created By UID", (record) => record.createdByUid],
    ];
    const rows = [
      columns.map(([label]) => csvCell(label)).join(","),
      ...records.map((record) =>
        columns.map(([, getValue]) => csvCell(getValue(record))).join(","),
      ),
    ];
    const blob = new Blob([`\uFEFF${rows.join("\r\n")}`], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `REC-HR-Data-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  async function previewHrImport(file?: File) {
    if (!file) return;
    try {
      setImportBusy(true);
      setError("");
      const rows = parseCsv(await file.text());
      const headers = rows[0]?.map((value) => value.replace(/^\uFEFF/, "").trim()) || [];
      const rowObjects = rows.slice(1).map((row) =>
        Object.fromEntries(headers.map((header, index) => [header, row[index] || ""])),
      );
      const byId = new Map(records.map((record) => [record.id, record]));
      const byCnic = new Map(records.filter((record) => record.cnic).map((record) => [normalizeCnic(record.cnic), record]));
      const importedKeys = new Set<string>();
      const seenIds = new Set<string>();
      const recordFields: [keyof Omit<HrRecord, "id" | "createdAt" | "createdByUid">, string][] = [
        ["category", "Category"], ["firstName", "First Name"], ["surname", "Surname"], ["fatherName", "Father Name"], ["motherName", "Mother Name"], ["cnic", "CNIC / B-Form"], ["dateOfBirth", "Date of Birth"], ["contactNumber", "Contact Number"], ["email", "Email"], ["nationality", "Nationality"], ["building", "Building / Address"], ["flatNumber", "Flat Number"], ["occupation", "Occupation"], ["attendedSchool", "School"], ["qualification", "Qualification"], ["lastRecQualification", "Last REC"], ["recQualification", "REC Qualification"], ["gender", "Gender"], ["schoolReason", "School Reason"], ["professionalExperience", "Professional Experience"], ["documentUrl", "NIC / B-Form Link"], ["photoUrl", "Photo Link"], ["irn", "REC IRN Number"], ["previousRec", "Previous REC"],
      ];
      const changes: HrImportChange[] = [];
      for (const row of rowObjects) {
        const value = (header: string) => String(row[header] || "").trim();
        const data: Omit<HrRecord, "id" | "createdAt" | "createdByUid"> = {
          category: normalizeHrCategories(value("Category")),
          firstName: value("First Name"),
          surname: value("Surname"),
          fatherName: value("Father Name"),
          motherName: value("Mother Name"),
          cnic: formatCnic(value("CNIC / B-Form")),
          dateOfBirth: value("Date of Birth"),
          contactNumber: value("Contact Number"),
          email: value("Email"),
          nationality: value("Nationality"),
          building: value("Building / Address"),
          flatNumber: value("Flat Number"),
          occupation: value("Occupation"),
          attendedSchool: value("School"),
          qualification: value("Qualification"),
          lastRecQualification: value("Last REC") || value("REC Name") || value("Last REC Qualification"),
          recQualification: value("REC Qualification"),
          gender: value("Gender"),
          schoolReason: value("School Reason"),
          professionalExperience: value("Professional Experience"),
          documentUrl: value("NIC / B-Form Link"),
          photoUrl: value("Photo Link"),
          irn: value("REC IRN Number"),
          previousRec: value("Previous REC"),
          active: value("Status").toUpperCase() !== "N/A",
        };
        const rowId = String(row["Record ID"] || "").trim();
        const rowKey = rowId || normalizeCnic(data.cnic);
        if (rowKey && importedKeys.has(rowKey)) continue;
        if (rowKey) importedKeys.add(rowKey);
        const current = byId.get(rowId) || byCnic.get(normalizeCnic(data.cnic));
        if (current) {
          seenIds.add(current.id);
          const changedFields = recordFields.filter(([key]) => String(current[key] ?? "") !== String(data[key] ?? "")).map(([, header]) => header);
          if (current.active !== data.active) changedFields.push("Status");
          if (changedFields.length) changes.push({type: "update", record: current, data, changes: changedFields});
        } else if (data.firstName || data.surname || data.cnic) changes.push({type: "add", data});
      }
      records.forEach((record) => {
        if (!seenIds.has(record.id)) changes.push({type: "remove", record});
      });
      setImportChanges(changes);
      if (!changes.length) setSuccess("Uploaded HR file has no changes.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to read HR upload file.");
    } finally {
      setImportBusy(false);
      if (importInputRef.current) importInputRef.current.value = "";
    }
  }
  async function applyHrImport() {
    if (!importChanges?.length) return;
    try {
      setImportBusy(true);
      setError("");
      for (const change of importChanges) {
        if (change.type === "remove" && change.record) await archiveAndDeleteHrRecord(change.record);
        else if (change.data) await saveHrRecord(change.data, change.record?.id);
      }
      setSuccess("HR data changes applied successfully.");
      setImportChanges(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to apply HR data changes.");
    } finally {
      setImportBusy(false);
    }
  }
  async function restoreArchivedRecord(record: DeletedHrRecord) {
    try {
      setBusy(true);
      setError("");
      await restoreDeletedHrRecord(record);
      setSuccess(
        `${record.firstName} ${record.surname}`.trim() +
          " restored to Registration List.",
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to restore the registration record.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 sm:grid-cols-3">
        <button
          onClick={() => {
            setEditing(null);
            clearPendingPhoto();
            clearPendingDocument();
            setPhotoUrl("");
            setPhotoThumbnail("");
            setPhotoUploadMessage("");
            setDocumentUrl("");
            setDocumentThumbnail("");
            setDocumentMessage("");
            setAge("");
            setSelectedCategories([]);
            setCategoryMenuOpen(false);
            formRef.current?.reset();
            setTab("create");
          }}
          className={`${tab === "create" ? "btn-primary" : "btn-secondary"} justify-center`}
        >
          Create Registration
        </button>
        <button
          onClick={() => setTab("list")}
          className={`${tab === "list" ? "btn-primary" : "btn-secondary"} justify-center`}
        >
          Registration List
        </button>
        {canLead && (
          <button
            onClick={() => setTab("deleted")}
            className={`${tab === "deleted" ? "btn-primary" : "btn-secondary"} justify-center`}
          >
            <Trash2 size={16} />
            Deleted HR Data
            {deletedRecords.length > 0 && (
              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-700">
                {deletedRecords.length}
              </span>
            )}
          </button>
        )}
      </div>
      {!accessLoading && !canWrite && (
        <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700">
          MIS portfolio access is required to create registration records.
        </p>
      )}
      {error && (
        <div role="alert" className="fixed left-1/2 top-3 z-[100] flex w-[calc(100%-1.5rem)] max-w-2xl -translate-x-1/2 items-start gap-3 rounded-xl border border-red-700 bg-red-600 p-3 text-sm font-semibold text-white shadow-xl">
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" onClick={()=>setError("")} className="grid h-6 w-6 shrink-0 place-items-center rounded-md hover:bg-red-700" aria-label="Close error"><X size={16}/></button>
        </div>
      )}
      {success && (
        <p className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-700">
          {success}
        </p>
      )}
      {tab === "create" ? (
        <form ref={formRef} onSubmit={submit} className="card p-5">
          <div className="mb-5 flex items-center gap-2">
            <Users className="text-primary" size={20} />
            <div>
              <h2 className="font-bold">
                {editing
                  ? "Edit Registration Record"
                  : "Create Registration Record"}
              </h2>
              <p className="text-xs text-slate-500">
                Fields follow the REC registration data.
              </p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="relative lg:col-span-3">
              <span className="label">Category *</span>
              <button
                type="button"
                onClick={() => setCategoryMenuOpen((value) => !value)}
                className="input flex items-center justify-between text-left"
                aria-haspopup="listbox"
                aria-expanded={categoryMenuOpen}
              >
                <span className={selectedCategories.length ? "text-slate-900" : "text-slate-400"}>
                  {selectedCategories.length
                    ? selectedCategories.join(", ")
                    : "Select category"}
                </span>
                <ChevronDown
                  size={16}
                  className={`shrink-0 text-slate-400 transition ${categoryMenuOpen ? "rotate-180" : ""}`}
                />
              </button>
              {categories.map((category) => (
                <input
                  key={category}
                  name="category"
                  type="checkbox"
                  value={category}
                  checked={selectedCategories.some((item) => item.toLowerCase() === category.toLowerCase())}
                  onChange={(event) =>
                    setSelectedCategories((current) =>
                      event.target.checked
                        ? [...current, category]
                        : current.filter((item) => item.toLowerCase() !== category.toLowerCase()),
                    )
                  }
                  className="hidden"
                  readOnly
                />
              ))}
              {categoryMenuOpen && (
                <div
                  className="absolute left-0 right-0 top-full z-30 mt-2 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
                  role="listbox"
                  aria-label="Category"
                >
                {categories.map((category) => (
                  <label
                    key={category}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={selectedCategories.some((item) => item.toLowerCase() === category.toLowerCase())}
                      onChange={(event) =>
                        setSelectedCategories((current) =>
                          event.target.checked
                            ? [...current, category]
                            : current.filter((item) => item.toLowerCase() !== category.toLowerCase()),
                        )
                      }
                      className="h-4 w-4"
                    />
                    {category}
                  </label>
                ))}
                </div>
              )}
            </div>
            <label>
              <span className="label">First Name *</span>
              <input name="firstName" required className="input" />
            </label>
            <label>
              <span className="label">Surname *</span>
              <input name="surname" required className="input" />
            </label>
            <label>
              <span className="label">Father Name *</span>
              <input name="fatherName" required className="input" />
            </label>
            <label>
              <span className="label">Mother Name</span>
              <input name="motherName" className="input" />
            </label>
            <label>
              <span className="label">CNIC / B-Form *</span>
              <input
                name="cnic"
                required
                inputMode="numeric"
                maxLength={15}
                pattern="[0-9]{5}-[0-9]{7}-[0-9]"
                placeholder="00000-0000000-0"
                title="Use the format 00000-0000000-0"
                onChange={(event) => {
                  event.currentTarget.value = formatCnic(
                    event.currentTarget.value,
                  );
                }}
                className="input"
              />
            </label>
            <label>
              <span className="label">Date of Birth</span>
              <input name="dateOfBirth" type="date" className="input" onChange={(event)=>setAge(calculateAge(event.target.value))} />
            </label>
            <label>
              <span className="label">Age (Automatic)</span>
              <input value={age} readOnly placeholder="Calculated from DOB" className="input bg-slate-50" />
            </label>
            <label>
              <span className="label">Contact Number *</span>
              <input name="contactNumber" required className="input" />
            </label>
            <label>
              <span className="label">Email Address</span>
              <input name="email" className="input" />
            </label>
            <label>
              <span className="label">Nationality</span>
              <select name="nationality" className="input">
                <option value="">Select nationality</option>
                {[...new Set([
                  ...dataSettings.nationalities,
                  ...(editing?.nationality ? [editing.nationality] : []),
                ])].map((nationality) => (
                  <option key={nationality}>{nationality}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Building / Address</span>
              <select name="building" className="input">
                <option value="">Select building / address</option>
                {[...new Set([
                  ...dataSettings.buildings,
                  ...(editing?.building ? [editing.building] : []),
                ])].map((building) => (
                  <option key={building}>{building}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Flat Number</span>
              <input name="flatNumber" className="input" />
            </label>
            <label>
              <span className="label">Occupation / Current Job</span>
              <input name="occupation" className="input" />
            </label>
            <label>
              <span className="label">Attending / Attended School</span>
              <select name="attendedSchool" className="input">
                <option value="">Select</option>
                <option>Yes</option>
                <option>No</option>
              </select>
            </label>
            <label>
              <span className="label">Latest Secular Qualification</span>
              <select name="qualification" className="input">
                <option value="">Select qualification</option>
                {[...new Set([
                  ...dataSettings.secularQualifications,
                  ...(editing?.qualification ? [editing.qualification] : []),
                ])].map((qualification) => (
                  <option key={qualification}>{qualification}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Last REC Name</span>
              <input name="lastRecQualification" className="input" />
            </label>
            <label>
              <span className="label">REC Qualification</span>
              <select name="recQualification" className="input">
                <option value="">Select REC qualification</option>
                {[...new Set([
                  ...dataSettings.recQualifications,
                  ...(editing?.recQualification ? [editing.recQualification] : []),
                ])].map((qualification) => (
                  <option key={qualification}>{qualification}</option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">Gender</span>
              <select name="gender" className="input">
                <option value="">Select gender</option>
                <option>Male/Boy</option>
                <option>Female/Girl</option>
              </select>
            </label>
            <label>
              <span className="label">If no, reason</span>
              <input name="schoolReason" className="input" />
            </label>
            <label>
              <span className="label">Professional Experience</span>
              <input name="professionalExperience" className="input" />
            </label>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2 lg:col-span-3">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="grid h-28 w-40 shrink-0 place-items-center overflow-hidden rounded-xl border-2 border-white bg-white text-slate-400 shadow-sm">
                  {documentThumbnail || documentUrl ? <SecureImage src={documentThumbnail || getPhotoDisplayUrl(documentUrl)} alt="NIC or B-Form preview" loading="lazy" className="h-full w-full object-cover"/>:<ImagePlus size={32}/>} 
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900">NIC / B-Form Picture</p>
                  <p className="mt-1 text-xs text-slate-500">Take a clear photo or upload an existing image.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={()=>{setCameraFacing("environment");setCameraTarget("document")}} disabled={documentBusy || busy} className="btn-primary disabled:opacity-50">{documentBusy?<Loader2 size={16} className="animate-spin"/>:<Camera size={16}/>} Capture</button>
                    <button type="button" onClick={()=>documentUploadInputRef.current?.click()} disabled={documentBusy || busy} className="btn-secondary disabled:opacity-50"><ImagePlus size={16}/> Upload</button>
                    {(documentThumbnail || documentUrl)&&<button type="button" onClick={()=>{clearPendingDocument();setDocumentUrl("");setDocumentThumbnail("");setDocumentMessage("NIC/B-Form image removed from this record.");}} disabled={documentBusy || busy} className="btn-secondary text-rose-600 disabled:opacity-50"><Trash2 size={16}/> Remove</button>}
                  </div>
                  <input ref={documentCaptureInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={event=>void selectDocument(event.target.files?.[0])}/>
                  <input ref={documentUploadInputRef} type="file" accept="image/*" className="hidden" onChange={event=>void selectDocument(event.target.files?.[0])}/>
                  {documentMessage&&<p className={`mt-2 text-xs ${documentMessage.includes("ready")||documentMessage.includes("uploaded")?"text-emerald-600":"text-amber-700"}`}>{documentMessage}</p>}
                </div>
              </div>
              <label className="mt-4 block"><span className="label inline-flex items-center gap-1.5"><Link2 size={14}/> NIC/B-Form Link</span><input type="text" value={documentUrl} onChange={event=>{clearPendingDocument();setDocumentUrl(event.target.value);setDocumentThumbnail("");setDocumentMessage("");}} placeholder="Automatically filled after submit, or paste an image link" className="input"/></label>
              <p className="mt-2 text-[10px] text-slate-400">Compressed locally for this device and uploaded only when this form is submitted.</p>
            </div>
            <div className="order-first rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2 lg:col-span-3">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                <div className="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-white bg-white text-slate-400 shadow-sm">
                  {photoThumbnail || photoUrl ? (
                    <SecureImage
                      src={photoThumbnail || getPhotoDisplayUrl(photoUrl)}
                      alt="HR photo preview"
                      className="h-full w-full object-cover"
                      onError={(event) => {
                        event.currentTarget.style.display = "none";
                      }}
                    />
                  ) : (
                    <Users size={32} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900">
                    Profile Photo
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Capture with the front camera, upload from this device, or
                    paste an existing photo link.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => { setCameraFacing("user"); setCameraTarget("photo"); }}
                      disabled={photoUploadBusy || busy}
                      className="btn-primary disabled:opacity-50"
                    >
                      {photoUploadBusy ? (
                        <Loader2 size={16} className="animate-spin" />
                      ) : (
                        <Camera size={16} />
                      )}
                      Capture
                    </button>
                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      disabled={photoUploadBusy || busy}
                      className="btn-secondary disabled:opacity-50"
                    >
                      <ImagePlus size={16} /> Upload
                    </button>
                    {(photoUrl || photoThumbnail) && (
                      <button
                        type="button"
                        onClick={() => {
                          clearPendingPhoto();
                          setPhotoUrl("");
                          setPhotoThumbnail("");
                          setPhotoUploadMessage(
                            "Photo removed from this record.",
                          );
                        }}
                        disabled={photoUploadBusy || busy}
                        className="btn-secondary text-rose-600 disabled:opacity-50"
                      >
                        <Trash2 size={16} /> Remove
                      </button>
                    )}
                  </div>
                  <input
                    ref={captureInputRef}
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="hidden"
                    onChange={(event) => selectPhoto(event.target.files?.[0])}
                  />
                  <input
                    ref={uploadInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => selectPhoto(event.target.files?.[0])}
                  />
                  {photoUploadMessage && (
                    <p
                      className={`mt-2 text-xs ${photoUploadMessage.includes("uploaded") ? "text-emerald-600" : "text-amber-700"}`}
                    >
                      {photoUploadMessage}
                    </p>
                  )}
                </div>
              </div>
              <label className="mt-4 block">
                <span className="label inline-flex items-center gap-1.5">
                  <Link2 size={14} /> Photo Link
                </span>
                <input
                  name="photoUrl"
                  type="text"
                  value={photoUrl}
                  onChange={(event) => {
                    clearPendingPhoto();
                    setPhotoUrl(event.target.value);
                    setPhotoThumbnail("");
                    setPhotoUploadMessage("");
                  }}
                  placeholder="Automatically filled after upload, or paste a photo link"
                  className="input"
                />
              </label>
              <p className="mt-2 text-[10px] text-slate-400">
                Photos are compressed to the optimized size for this device.
                They upload to Firebase Storage only when the form is
                submitted. No separate Google Drive sign-in is required.
              </p>
            </div>
            <label>
              <span className="label">REC IRN Number</span>
              <input name="irn" className="input" />
            </label>
            <label>
              <span className="label">Previous REC</span>
              <input name="previousRec" className="input" placeholder="Previous REC / school details" />
            </label>
            <label>
              <span className="label">Status *</span>
              <select
                name="active"
                required
                className="input"
                defaultValue="true"
              >
                <option value="true">A</option>
                <option value="false">N/A</option>
              </select>
            </label>
          </div>
          <div className="mt-6 flex justify-end">
            <button disabled={busy || photoUploadBusy || documentBusy} className="btn-primary disabled:opacity-50">
              {busy ? "Saving..." : "Save Registration Record"}
            </button>
          </div>
        </form>
      ) : tab === "deleted" && canLead ? (
        <section className="card overflow-hidden">
          <div className="border-b bg-white p-4">
            <h2 className="font-bold">Deleted HR Data</h2>
            <p className="text-xs text-slate-500">
              {deletedRecords.length} archived registration records
            </p>
          </div>
          {deletedRecords.length ? (
            <div>
              <div className="divide-y md:hidden">
                {deletedRecords.map((record) => (
                  <article key={record.id} className="space-y-3 p-4">
                    <div className="flex items-center gap-3">
                      <HrAvatar record={record} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold">
                          {[record.firstName, record.surname]
                            .filter(Boolean)
                            .join(" ")}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {record.category} · {record.cnic}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs text-slate-500">
                      Deleted {new Date(record.deletedAt).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}
                    </p>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => void restoreArchivedRecord(record)}
                        disabled={busy}
                        className="btn-secondary disabled:opacity-50"
                      >
                        <RotateCcw size={16} />
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => setPermanentlyDeleting(record)}
                        disabled={busy}
                        className="btn bg-rose-600 text-white disabled:opacity-50"
                      >
                        <Trash2 size={16} />
                        Delete Forever
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">CNIC / B-Form</th>
                      <th className="px-4 py-3">Deleted</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {deletedRecords.map((record) => (
                      <tr key={record.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold">
                          <div className="flex items-center gap-3">
                            <HrAvatar record={record} />
                            <span>
                              {[record.firstName, record.surname]
                                .filter(Boolean)
                                .join(" ")}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">{record.category}</td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {new Date(record.deletedAt).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}
                        </td>
                        <td className="px-4 py-3">
                          {record.deleteReason || "Removed from HR data import"}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => void restoreArchivedRecord(record)}
                              disabled={busy}
                              className="rounded p-2 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-50"
                              title="Restore"
                            >
                              <RotateCcw size={16} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPermanentlyDeleting(record)}
                              disabled={busy}
                              className="rounded p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                              title="Delete forever"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <Empty text="No deleted HR records." />
          )}
        </section>
      ) : (
        <section className="card overflow-visible">
          <div className="space-y-3 border-b bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-bold">Registration Directory</h2>
                <p className="text-xs text-slate-500">
                  {filtered.length} of {records.length} registration records
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={downloadHrData}
                  disabled={!records.length}
                  className="btn-secondary shrink-0 disabled:opacity-50"
                >
                  <Download size={16} />
                  Download HR Data
                </button>
                {canWrite && (
                  <>
                    <button
                      type="button"
                      onClick={() => importInputRef.current?.click()}
                      disabled={importBusy}
                      className="btn-secondary shrink-0 disabled:opacity-50"
                    >
                      <Upload size={16} />
                      {importBusy ? "Checking..." : "Upload HR Data"}
                    </button>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(event) =>
                        void previewHrImport(event.target.files?.[0])
                      }
                    />
                  </>
                )}
              </div>
            </div>
            <label className="relative block w-full">
              <Search
                size={16}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                className="input w-full bg-slate-50 !pl-9"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search registrations..."
              />
            </label>
            <div
              ref={filtersRef}
              className="relative flex items-center gap-2"
              aria-label="Filter and sort registrations"
            >
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setOpenFilterMenu((current) =>
                      current === "status" ? null : "status",
                    )
                  }
                  aria-haspopup="listbox"
                  aria-expanded={openFilterMenu === "status"}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-3 text-xs font-semibold text-primary shadow-sm transition hover:bg-blue-100"
                >
                  <span>
                    {statusFilter === "all"
                      ? `All (${recordCount})`
                      : statusFilter === "active"
                        ? `A (${activeCount})`
                        : `N/A (${inactiveCount})`}
                  </span>
                  <ChevronDown
                    size={14}
                    className={`transition ${openFilterMenu === "status" ? "rotate-180" : ""}`}
                  />
                </button>
                {openFilterMenu === "status" && (
                  <div
                    className="absolute inset-x-0 top-full z-30 mt-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl sm:right-auto sm:w-44"
                    role="listbox"
                    aria-label="Status"
                  >
                    {[
                      { value: "all", label: "All", count: records.length },
                      { value: "active", label: "A", count: activeCount },
                      { value: "inactive", label: "N/A", count: inactiveCount },
                    ].map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="option"
                        aria-selected={statusFilter === option.value}
                        onClick={() => {
                          setStatusFilter(
                            option.value as "all" | "active" | "inactive",
                          );
                          setOpenFilterMenu(null);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                          statusFilter === option.value
                            ? "bg-primary text-white"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <span>
                          {option.label} ({option.count})
                        </span>
                        {statusFilter === option.value && <Check size={16} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 sm:max-w-72">
                <button
                  type="button"
                  onClick={() =>
                    setOpenFilterMenu((current) =>
                      current === "category" ? null : "category",
                    )
                  }
                  aria-haspopup="listbox"
                  aria-expanded={openFilterMenu === "category"}
                  className="flex h-10 w-full min-w-0 items-center justify-between gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-blue-200 hover:bg-blue-50"
                >
                  <span className="truncate">
                    {categoryFilter === "all"
                      ? "All Categories"
                      : categoryFilter}
                  </span>
                  <ChevronDown
                    size={14}
                    className={`shrink-0 transition ${openFilterMenu === "category" ? "rotate-180" : ""}`}
                  />
                </button>
                {openFilterMenu === "category" && (
                  <div
                    className="absolute inset-x-0 top-full z-30 mt-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl sm:left-28 sm:right-auto sm:w-80"
                    role="listbox"
                    aria-label="Category"
                  >
                    {["all", ...categories].map((category) => {
                      const isSelected = categoryFilter === category;
                      return (
                        <button
                          key={category}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            setCategoryFilter(category);
                            setOpenFilterMenu(null);
                          }}
                          className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                            isSelected
                              ? "bg-primary text-white"
                              : "text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <span>
                            {category === "all" ? "All Categories" : category}
                          </span>
                          {isSelected && (
                            <Check size={16} className="shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() =>
                  setSortDirection((current) =>
                    current === "asc" ? "desc" : "asc",
                  )
                }
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 shadow-sm hover:border-blue-200 hover:bg-blue-50 hover:text-primary"
                aria-label={`Sort names ${sortDirection === "asc" ? "Z to A" : "A to Z"}`}
                title={`Sort names ${sortDirection === "asc" ? "Z to A" : "A to Z"}`}
              >
                <ArrowUpDown size={15} />
                <span>{sortDirection === "asc" ? "A–Z" : "Z–A"}</span>
              </button>
            </div>
          </div>
          {filtered.length ? (
            <div>
              <div className="divide-y md:hidden">
                {filtered.map((record) => (
                  <article
                    key={record.id}
                    className="flex items-center gap-2.5 px-3 py-3 transition hover:bg-slate-50"
                  >
                    <HrAvatar record={record} />
                    <button
                      type="button"
                      onClick={() => setSelected(record)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate text-sm font-bold text-slate-900">
                        {[record.firstName, record.surname]
                          .filter(Boolean)
                          .join(" ")}
                      </span>
                      <span className="hidden">
                        {record.category} · {record.cnic}
                      </span>
                    </button>
                    <div className="shrink-0">
                      <Badge tone={record.active ? "green" : "slate"}>
                        {record.active ? "A" : "N/A"}
                      </Badge>
                    </div>
                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        onClick={() => setSelected(record)}
                        className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-primary"
                        aria-label={`View ${record.firstName} ${record.surname}`}
                      >
                        <Eye size={16} />
                      </button>
                      {canLead && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(record);
                              setTab("create");
                            }}
                            className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-blue-50 hover:text-primary"
                            aria-label={`Edit ${record.firstName} ${record.surname}`}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleting(record)}
                            className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                            aria-label={`Delete ${record.firstName} ${record.surname}`}
                            title="Delete"
                          >
                            <Trash2 size={16} />
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>

              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Actions</th>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Contact</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {filtered.map((record) => (
                      <tr key={record.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="flex gap-1">
                            <button
                              onClick={() => setSelected(record)}
                              className="rounded p-2 text-slate-500 hover:bg-blue-50 hover:text-primary"
                              title="View full record"
                            >
                              <Eye size={16} />
                            </button>
                            {canLead && (
                              <>
                                <button
                                  onClick={() => {
                                    setEditing(record);
                                    setTab("create");
                                  }}
                                  className="rounded p-2 text-slate-500 hover:bg-blue-50 hover:text-primary"
                                  title="Edit"
                                >
                                  <Pencil size={16} />
                                </button>
                                <button
                                  onClick={() => setDeleting(record)}
                                  className="rounded p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                                  title="Delete"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-semibold">
                          <div className="flex items-center gap-3">
                            <HrAvatar record={record} />
                            <span>
                              {[record.firstName, record.surname]
                                .filter(Boolean)
                                .join(" ")}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">{record.category}</td>
                        <td className="px-4 py-3">{record.contactNumber}</td>
                        <td className="px-4 py-3">
                          <Badge tone={record.active ? "green" : "slate"}>
                            {record.active ? "A" : "N/A"}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <Empty
              text={
                records.length
                  ? "No registration records match your search."
                  : "No registration records have been created yet."
              }
            />
          )}
        </section>
      )}
      {selected && (
        <div className="fixed inset-0 z-[80] grid place-items-center overflow-hidden bg-slate-950/50 p-3 sm:p-4">
          <article
            className="max-h-[90dvh] w-full max-w-3xl overscroll-contain overflow-x-hidden overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="registration-details-title"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3 sm:gap-4">
                <button
                  type="button"
                  onClick={() => {
                    const photoUrl = getHrPhotoUrl(selected);
                    if (photoUrl) setPhotoPreview(photoUrl);
                  }}
                  disabled={!getHrPhotoUrl(selected)}
                  className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-default"
                  aria-label="Open profile photo"
                >
                  <HrAvatar record={selected} large />
                </button>
                <div className="min-w-0">
                  <h2
                    id="registration-details-title"
                    className="truncate text-lg font-bold"
                  >
                    {selected.firstName} {selected.surname}
                  </h2>
                  <p className="break-words text-sm text-slate-500">
                    {selected.category}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setPhotoPreview(null);
                  setSelected(null);
                }}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg hover:bg-slate-100"
                aria-label="Close record details"
              >
                <X size={20} />
              </button>
            </div>
            <div className="mt-5 grid gap-3 text-sm sm:grid-cols-2">
              {[
                ["Father Name", selected.fatherName],
                ["Mother Name", selected.motherName],
                ["CNIC / B-Form", selected.cnic],
                ["Date of Birth", selected.dateOfBirth],
                ["Age", calculateAge(selected.dateOfBirth)],
                ["Contact", selected.contactNumber],
                ["Email", selected.email],
                ["Nationality", selected.nationality],
                ["Building / Address", selected.building],
                ["Flat Number", selected.flatNumber],
                ["Status", selected.active ? "A" : "N/A"],
                ["Occupation", selected.occupation],
                ["School", selected.attendedSchool],
                ["Qualification", selected.qualification],
                ["Last REC", selected.lastRecQualification],
                ["REC Qualification", selected.recQualification],
                ["Gender", selected.gender],
                ["Professional Experience", selected.professionalExperience],
                ["REC IRN", selected.irn],
                ["Previous REC", selected.previousRec],
              ].map(([label, value]) => (
                <p key={label} className="min-w-0 break-words">
                  <b>{label}:</b> {value || "—"}
                </p>
              ))}
            </div>
            {selected.documentUrl && (
              <button type="button" className="btn-secondary mt-5" onClick={() => void openPrivateStorageObject(selected.documentUrl)}>
                Open CNIC / B-Form
              </button>
            )}
          </article>
        </div>
      )}
      {photoPreview && selected && (
        <div className="fixed inset-0 z-[90] grid place-items-center overflow-hidden bg-slate-950/85 p-4">
          <div
            className="relative flex max-h-[92dvh] w-full max-w-4xl items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={`Photo of ${selected.firstName} ${selected.surname}`}
          >
            <SecureImage
              src={photoPreview}
              alt={`${selected.firstName} ${selected.surname}`}
              className="max-h-[88dvh] max-w-full rounded-2xl bg-white object-contain shadow-2xl"
            />
            <button
              type="button"
              onClick={() => setPhotoPreview(null)}
              className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-white/95 text-slate-800 shadow-lg"
              aria-label="Close photo"
            >
              <X size={22} />
            </button>
          </div>
        </div>
      )}
      {importChanges && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4">
          <div className="max-h-[90dvh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">Approve HR Data Changes</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Only these detected changes will be applied.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setImportChanges(null)}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-slate-100"
                aria-label="Close import review"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {(["add", "update", "remove"] as const).map((type) => (
                <div
                  key={type}
                  className="rounded-xl border border-slate-200 p-3 text-center"
                >
                  <strong className="block text-2xl text-primary">
                    {importChanges.filter((change) => change.type === type).length}
                  </strong>
                  <span className="text-xs font-semibold uppercase text-slate-500">
                    {type === "add"
                      ? "Add"
                      : type === "update"
                        ? "Change"
                        : "Remove"}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-5 max-h-[46dvh] divide-y overflow-y-auto rounded-xl border">
              {importChanges.length ? (
                importChanges.map((change, index) => {
                  const name = change.record
                    ? `${change.record.firstName} ${change.record.surname}`.trim()
                    : `${change.data?.firstName || ""} ${change.data?.surname || ""}`.trim();
                  return (
                    <div key={`${change.type}-${index}`} className="p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          tone={
                            change.type === "remove"
                              ? "rose"
                              : change.type === "add"
                                ? "green"
                                : "amber"
                          }
                        >
                          {change.type === "add"
                            ? "Add"
                            : change.type === "update"
                              ? "Change"
                              : "Remove"}
                        </Badge>
                        <strong>
                          {name ||
                            change.data?.cnic ||
                            change.record?.cnic ||
                            "Unnamed record"}
                        </strong>
                      </div>
                      {change.type === "remove" ? (
                        <p className="mt-1 text-xs text-slate-500">
                          Will move to deleted HR data archive.
                        </p>
                      ) : change.changes?.length ? (
                        <p className="mt-1 text-xs text-slate-500">
                          Fields: {change.changes.join(", ")}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs text-slate-500">
                          New registration record.
                        </p>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="p-6 text-center text-sm text-slate-500">
                  No changes found.
                </p>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setImportChanges(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void applyHrImport()}
                disabled={!importChanges.length || importBusy}
                className="btn-primary disabled:opacity-50"
              >
                {importBusy ? "Applying..." : "Approve & Apply"}
              </button>
            </div>
          </div>
        </div>
      )}
      {deleting && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">Move to Deleted HR Data</h2>
            <p className="mt-2 text-sm text-slate-500">
              Move {deleting.firstName} {deleting.surname} out of the active
              registration list? A Lead can restore this record later.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setDeleting(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  try {
                    setBusy(true);
                    await archiveAndDeleteHrRecord(
                      deleting,
                      "Deleted from Registration List",
                    );
                    setDeleting(null);
                    setSuccess("Registration record moved to Deleted HR Data.");
                  } catch (e) {
                    setError(
                      e instanceof Error
                        ? e.message
                        : "Unable to delete registration record.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
                className="btn bg-rose-600 text-white"
              >
                {busy ? "Moving..." : "Move to Deleted"}
              </button>
            </div>
          </div>
        </div>
      )}
      {cameraTarget && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/70 p-4"><div className="w-full max-w-2xl rounded-2xl bg-white p-4 shadow-2xl"><div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Capture {cameraTarget === "photo" ? "Profile Photo" : "NIC / B-Form Picture"}</h2><button type="button" onClick={() => setCameraTarget(null)}><X size={20}/></button></div><video ref={cameraVideoRef} playsInline muted className="aspect-video w-full rounded-xl bg-black object-contain"/><canvas ref={cameraCanvasRef} className="hidden"/><div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => setCameraTarget(null)} className="btn-secondary">Cancel</button><button type="button" onClick={() => setCameraFacing((current) => current === "user" ? "environment" : "user")} className="btn-secondary sm:hidden">{cameraFacing === "user" ? "Use Back Camera" : "Use Front Camera"}</button><button type="button" onClick={captureHrCamera} className="btn-primary"><Camera size={15}/> Use Photo</button></div></div></div>
      )}
      {permanentlyDeleting && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">Permanently Delete HR Record</h2>
            <p className="mt-2 text-sm text-slate-500">
              Permanently delete {permanentlyDeleting.firstName}{" "}
              {permanentlyDeleting.surname}? This cannot be restored.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPermanentlyDeleting(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    setBusy(true);
                    setError("");
                    await permanentlyDeleteHrRecord(permanentlyDeleting.id);
                    setPermanentlyDeleting(null);
                    setSuccess("HR record permanently deleted.");
                  } catch (reason) {
                    setError(
                      reason instanceof Error
                        ? reason.message
                        : "Unable to permanently delete the HR record.",
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
                disabled={busy}
                className="btn bg-rose-600 text-white disabled:opacity-50"
              >
                {busy ? "Deleting..." : "Delete Forever"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
