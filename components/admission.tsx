"use client";

import { ChangeEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Camera,
  SwitchCamera,
  Check,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  FileText,
  FilePenLine,
  FileSpreadsheet,
  ImagePlus,
  Loader2,
  Pencil,
  Phone,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  AdmissionDraft,
  AdmissionDocument,
  AdmissionFormData,
  AdmissionType,
  AdditionalAdmissionGuardian,
  MisDataSettings,
  ParentGuardian,
  StudentAdmission,
  defaultAdmissionAgeCriteria,
  defaultAdmissionBuildings,
  defaultAdmissionNationalities,
  defaultEducationBoards,
  defaultRecQualifications,
  defaultSecularQualifications,
  defaultSchoolClasses,
} from "@/lib/data";
import {
  deleteAdmissionDraft,
  deleteStudentAdmission,
  approveStudentAdmission,
  findAdmissionParentByNic,
  saveAdmissionDraft,
  moveStudentToTc,
  normalizeAdmissionIdentifier,
  restoreStudentFromTc,
  submitAdmission,
  subscribeAdmissionData,
  updateStudentAdmission,
  updateStudentTcInformation,
  updateStudentAdmissionStatus,
} from "@/lib/realtime-data";
import {
  hasAdmissionApprovalAccess,
  hasPortfolioWriteAccess,
  useCurrentPerson,
} from "@/lib/use-current-person";
import {
  compressHrPhoto,
  deleteFirebaseUpload,
  uploadHrPhotoToFirebase,
} from "@/lib/firebase-storage-upload";
import { Badge, Empty } from "./ui";
import { StudentPhoto } from "@/components/student-photo";
import { SecureImage } from "@/components/secure-image";
import { downloadPrivateStorageObject, getPrivateStorageObjectUrl, normalizePrivateStorageReference } from "@/lib/secure-storage";

function formatAdmissionDate(value?: string) {
  if (!value) return "Not recorded";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

const steps = [
  "Admission Setup",
  "Student Details",
  "Parent / Guardian",
  "Address & Documents",
  "Review",
];

type UploadKind = "profile" | "bform" | "parentNic" | "tc" | "other";
type DocumentKind = Exclude<UploadKind, "profile">;

function admissionCsvCell(value: unknown) {
  const text = Array.isArray(value) ? value.join(" | ") : String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function parseAdmissionCsv(text: string) {
  return text.trim().split(/\r?\n/).filter(Boolean).map((line) => {
    const cells: string[] = []; let cell = ""; let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = !quoted;
      else if (ch === "," && !quoted) { cells.push(cell); cell = ""; }
      else cell += ch;
    }
    cells.push(cell); return cells;
  });
}
type PreparedDocument = { blob: Blob; previewUrl: string; size: number };
type FieldErrors = Record<string, string>;
type OnlineLocation = { country: string; cities: string[] };
type CameraMode =
  | { target: "profile" }
  | { target: "parent" }
  | { target: "document"; kind: DocumentKind };

const documentLabels: Record<Exclude<UploadKind, "profile">, string> = {
  bform: "Student B-Form",
  parentNic: "Parent/Guardian NIC",
  tc: "Transfer Certificate",
  other: "Other Document",
};

const getDriveImageUrl = (url: string) => {
  const driveMatch = url.match(/(?:\/d\/|id=)([\w-]+)/);
  return driveMatch
    ? `https://drive.google.com/thumbnail?id=${driveMatch[1]}&sz=w1000`
    : url;
};

const todayInPakistan = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const currentTimestamp = () => Date.now();

const calculateAgeParts = (dateOfBirth: string, reference: string) => {
  if (!dateOfBirth || !reference) return "";
  const birthDate = new Date(`${dateOfBirth}T00:00:00`);
  const referenceDate = new Date(`${reference}T00:00:00`);
  if (Number.isNaN(birthDate.getTime()) || Number.isNaN(referenceDate.getTime())) return "";
  let totalMonths =
    (referenceDate.getFullYear() - birthDate.getFullYear()) * 12 +
    referenceDate.getMonth() -
    birthDate.getMonth();
  if (referenceDate.getDate() < birthDate.getDate()) totalMonths -= 1;
  if (totalMonths < 0) return "";
  return { years: Math.floor(totalMonths / 12), months: totalMonths % 12 };
};

const calculateAgeOnDate = (dateOfBirth: string, reference: string) => {
  const age = calculateAgeParts(dateOfBirth, reference);
  if (!age) return "";
  return `${age.years} ${age.years === 1 ? "year" : "years"} ${age.months} ${age.months === 1 ? "month" : "months"}`;
};

const whatsappUrl = (phone?: string | null) => {
  const digits = String(phone ?? "").replace(/\D/g, "");
  const international = digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
  return international ? `https://wa.me/${international}` : "";
};

const WhatsAppIcon = ({ size = 15 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <circle cx="16" cy="16" r="15" fill="#25D366" />
    <path fill="#fff" d="M22.7 18.6c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-1.6-.8-2.7-1.4-3.8-3.2-.3-.5.3-.5.8-1.7.1-.3.1-.5 0-.7-.1-.2-.7-1.7-.9-2.3-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.1 1.1-1.1 2.6s1.1 3 1.2 3.2c.1.2 2.1 3.2 5.1 4.5 1.9.8 2.6.9 3.5.8.6-.1 1.9-.8 2.1-1.5.3-.7.3-1.3.2-1.4-.1-.2-.3-.3-.5-.4Z" />
  </svg>
);

const importDigits = (value?: string | null) => String(value ?? "").replace(/\D/g, "");
const importHeader = (value?: string | null) => String(value ?? "").trim().toLowerCase().replace(/[\s_-]+/g, "");
const importText = (value: unknown) => String(value ?? "").trim();
const normalizedSrin = (value: unknown) =>
  normalizeAdmissionIdentifier(String(value ?? ""));
const duplicateSrinWarning = (student: StudentAdmission) => {
  const transferLabel = student.status === "TC" ? " · Transfer Student" : "";
  return `This SIRN is already assigned to ${student.firstName || "Unnamed"} ${student.lastName || "student"} · ${student.recClass || "Class not assigned"}${transferLabel}. Please check and enter the correct SIRN.`;
};
const importValue = (row: Record<string, string>, ...names: string[]) => {
  const wanted = names.map(importHeader);
  const key = Object.keys(row).find((candidate) => wanted.includes(importHeader(candidate)));
  return key ? importText(row[key]) : "";
};

const importDate = (value: string) => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;
};

const importedClass = (value: string) => {
  const normalized = value.trim().toLowerCase().replace(/[\s_-]+/g, "");
  const aliases: Record<string, string> = {
    nur: "Nursery",
    nursery: "Nursery",
    kgii: "KG-II",
    // HRE-I is the canonical label for the level after Class 10.
    hrei: "HRE-I",
    hrii: "HRE-II",
  };
  return aliases[normalized] || defaultAdmissionAgeCriteria.find((item) => item.className.toLowerCase().replace(/[\s_-]+/g, "") === normalized)?.className || (normalized.match(/^\d+$/) ? `Class ${normalized}` : value.trim());
};

const studentWarnings = (student: Pick<StudentAdmission, keyof AdmissionFormData>) => {
  const warnings: string[] = [];
  const required: [keyof AdmissionFormData, string][] = [
    ["firstName", "First name is missing."],
    ["lastName", "Last name is missing."],
    ["gender", "Gender is missing."],
    ["dateOfBirth", "Date of birth is missing."],
    ["nationality", "Nationality is missing."],
    ["recClass", "Class is missing."],
    ["building", "Building is missing."],
    ["flatNumber", "Flat number is missing."],
    ["country", "Country is missing."],
    ["city", "City is missing."],
    ["emergencyName", "Emergency contact name is missing."],
    ["emergencyNumber", "Emergency contact number is missing."],
    ["emergencyRelationship", "Emergency relationship is missing."],
  ];
  required.forEach(([key, message]) => {
    if (!String(student[key] || "").trim()) warnings.push(message);
  });
  if (!String(student.registrationNumber || "").trim()) warnings.push("SIRN is missing.");
  if (student.bformPending) warnings.push("B-Form is missing or marked pending.");
  else if (importDigits(student.bform).length !== 13) warnings.push("B-Form must contain 13 digits.");
  if (/afghan/i.test(student.nationality) && student.familyNumberPending) warnings.push("Family Number is marked unavailable/pending.");
  else if (/afghan/i.test(student.nationality || "") && !String(student.familyNumber || "").trim()) warnings.push("Family Number is required for Afghan nationality.");
  const hasParentAvailabilityFlags = typeof student.parentInformationUnavailable === "boolean" && typeof student.secondaryParentInformationUnavailable === "boolean";
  if (hasParentAvailabilityFlags) {
    const guardianSlots = [
      { role: student.parentRelationship, unavailable: student.parentInformationUnavailable, name: student.parentFullName, nic: student.parentNic, nicPending: student.parentNicPending, mobile: student.parentPrimaryMobile },
      { role: student.secondaryParentRelationship, unavailable: student.secondaryParentInformationUnavailable, name: student.secondaryParentFullName, nic: student.secondaryParentNic, nicPending: false, mobile: student.secondaryParentPrimaryMobile },
    ];
    (["Father", "Mother"] as const).forEach((role) => {
      const guardian = guardianSlots.find((slot) => slot.role === role);
      if (!guardian) {
        warnings.push(`${role} information is missing.`);
        return;
      }
      if (guardian.unavailable) {
        warnings.push(`${role} information is marked unavailable.`);
        return;
      }
      if (!String(guardian.name || "").trim()) warnings.push(`${role} name is missing.`);
      if (guardian.nicPending) warnings.push(`${role} CNIC is marked unavailable/pending.`);
      else if (!String(guardian.nic || "").trim()) warnings.push(`${role} CNIC is missing.`);
      else if (importDigits(guardian.nic).length !== 13) warnings.push(`${role} CNIC must contain 13 digits.`);
      if (!String(guardian.mobile || "").trim()) warnings.push(`${role} mobile is missing.`);
      else if (importDigits(guardian.mobile).length < 10) warnings.push(`${role} mobile number is too short.`);
    });
  } else {
    if (!String(student.parentFullName || "").trim()) warnings.push("Parent name is missing.");
    if (student.parentNicPending) warnings.push("Guardian NIC is marked unavailable/pending.");
    else if (!String(student.parentNic || "").trim()) warnings.push("Parent CNIC is missing.");
    else if (importDigits(student.parentNic).length !== 13) warnings.push("Parent CNIC must contain 13 digits.");
    if (!String(student.parentPrimaryMobile || "").trim()) warnings.push("Parent mobile is missing.");
    else if (importDigits(student.parentPrimaryMobile).length < 10) warnings.push("Parent mobile number is too short.");
  }
  (student.additionalGuardians || []).forEach((guardian, index) => {
    if (guardian.informationUnavailable) {
      warnings.push(`Additional guardian ${index + 1} information is marked unavailable.`);
      return;
    }
    if (!String(guardian.fullName || "").trim()) warnings.push(`Additional guardian ${index + 1} name is missing.`);
    if (!String(guardian.relationship || "").trim()) warnings.push(`Additional guardian ${index + 1} relationship is missing.`);
    if (!guardian.nicPending && !String(guardian.nic || "").trim()) warnings.push(`Additional guardian ${index + 1} CNIC is missing.`);
    if (!String(guardian.primaryMobile || "").trim()) warnings.push(`Additional guardian ${index + 1} mobile is missing.`);
  });
  const dob = new Date(`${student.dateOfBirth}T00:00:00`);
  const admissionDate = new Date(`${student.admissionDate}T00:00:00`);
  if (student.dateOfBirth && Number.isNaN(dob.getTime())) warnings.push("Date of birth is invalid.");
  if (student.dateOfBirth && !Number.isNaN(dob.getTime()) && dob > new Date()) warnings.push("Date of birth is in the future.");
  if (student.dateOfBirth && student.admissionDate && !Number.isNaN(dob.getTime()) && !Number.isNaN(admissionDate.getTime()) && dob > admissionDate) warnings.push("Date of birth is after the admission date.");
  if (!student.profilePhotoUrl) warnings.push("Student profile photo is missing.");
  if (!student.parentPhotoUrl) warnings.push("Parent/guardian photo is missing.");
  const documentKinds = new Set((student.documents || []).map((document) => document.kind));
  if (!documentKinds.has("bform")) warnings.push("B-Form document photo is missing.");
  if (!documentKinds.has("parentNic")) warnings.push("Guardian NIC document photo is missing.");
  return warnings;
};

const isLowLevelWarning = (warning: string) =>
  warning.includes("information is marked unavailable.") ||
  warning === "SIRN is missing." ||
  warning === "Student profile photo is missing." ||
  warning === "Parent/guardian photo is missing." ||
  warning === "B-Form document photo is missing." ||
  warning === "Guardian NIC document photo is missing.";

type StudentExcelPreview = { rowNumber: number; data: AdmissionFormData; warnings: string[] };

const hasLinkedParent = (student: StudentAdmission, parentId: string) =>
  student.parentId === parentId ||
  (student.parentIds || []).includes(parentId) ||
  (student.secondaryParentIds || []).includes(parentId);

const formatPersonName = (value?: string | null) =>
  (value || "")
    .toLowerCase()
    .replace(/(^|[\s'-])([a-z])/g, (_, separator: string, letter: string) =>
      `${separator}${letter.toUpperCase()}`,
    );

const personNameFields: (keyof AdmissionFormData)[] = [
  "firstName",
  "middleName",
  "lastName",
  "parentFullName",
  "secondaryParentFullName",
  "emergencyName",
];

const emptyAdmission = (): AdmissionFormData => ({
  admissionType: "new",
  registrationNumber: "",
  srinPending: true,
  admissionDate: todayInPakistan(),
  previousRecName: "",
  previousCity: "",
  tcNumber: "",
  leavingDate: "",
  transferReason: "",
  withoutTcReason: "",
  firstName: "",
  middleName: "",
  lastName: "",
  gender: "",
  dateOfBirth: "",
  nationality: "Pakistani",
  familyNumber: "",
  familyNumberPending: false,
  bform: "",
  bformPending: false,
  medicalOption: "none",
  medicalDetails: "",
  profilePhotoUrl: "",
  parentPhotoUrl: "",
  parentId: "",
  secondaryParentIds: [],
  parentFullName: "",
  parentRelationship: "Father",
  parentInformationUnavailable: false,
  parentNic: "",
  parentNicPending: false,
  parentPrimaryMobile: "",
  parentAlternateMobile: "",
  parentEmail: "",
  parentReligiousQualification: "",
  parentSecularQualification: "",
  parentOccupation: "",
  secondaryParentFullName: "",
  secondaryParentRelationship: "Mother",
  secondaryParentInformationUnavailable: false,
  secondaryParentNic: "",
  secondaryParentPrimaryMobile: "",
  secondaryParentAlternateMobile: "",
  secondaryParentEmail: "",
  secondaryParentReligiousQualification: "",
  secondaryParentSecularQualification: "",
  secondaryParentOccupation: "",
  additionalGuardians: [],
  building: "",
  flatNumber: "",
  block: "",
  country: "Pakistan",
  city: "Karachi",
  emergencySameAsParent: false,
  emergencyName: "",
  emergencyNumber: "",
  emergencyRelationship: "",
  recName: "Al-Haq REC",
  recClass: "",
  recSection: "",
  attendingSecularSchool: false,
  schoolName: "",
  schoolClass: "",
  schoolBoard: "",
  documents: [],
});

const emptyAdditionalGuardian = (): AdditionalAdmissionGuardian => ({
  id: `guardian-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  fullName: "",
  relationship: "",
  nic: "",
  nicPending: false,
  primaryMobile: "",
  alternateMobile: "",
  email: "",
  religiousQualification: "",
  secularQualification: "",
  occupation: "",
  informationUnavailable: false,
});

const admissionTypeLabel = (value: AdmissionType) =>
  value === "new"
    ? "New admission"
    : value === "transfer"
      ? "Transfer from another REC with TC"
      : "Other admission without TC";

const religiousQualifications = [
  "None",
  "IBT",
  "Nursery",
  "KG-I",
  "KG-II",
  ...Array.from({ length: 10 }, (_, index) => `Class ${index + 1}`),
  "HRE-I",
  "HRE-II",
];

const secularQualifications = [
  "None",
  "Below Matric",
  "Matric",
  "Intermediate",
  "Bachelor",
  "Master",
  "MPhil",
  "PhD",
];
const parentSectionGroup = (student: StudentAdmission) => {
  const value = `${student.recClass || ""} ${student.recSection || ""}`.trim().toUpperCase().replace(/\s+/g, " ");
  if (["IBTEDA", "NURSERY", "KG I", "KG-I", "KG-1", "KG 1", "KG-II", "KG II", "KG-2", "KG 2", "IBT", "ECD"].some((name) => value.includes(name))) return "ECD";
  if (value.includes("HRE-II") || value.includes("HRE II")) return "HRE";
  if (value.includes("HRE-I") || value.includes("HRE I")) return "STEP";
  const classNumber = value.match(/(?:CLASS\s*)?(\d+)/)?.[1] ? Number(value.match(/(?:CLASS\s*)?(\d+)/)?.[1]) : null;
  if (classNumber !== null && classNumber <= 3) return "LPS";
  if (classNumber !== null && classNumber <= 7) return "UPS";
  if (classNumber !== null && classNumber >= 8) return "STEP";
  return "";
};

const formatNic = (value?: string | null) => {
  const digits = (value || "").replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
};

function Field({
  label,
  required,
  error,
  children,
  wide,
}: {
  label: string;
  required?: boolean;
  error?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={wide ? "sm:col-span-2" : ""}>
      <span className="label">
        {label} {required && <span className="text-rose-500">*</span>}
      </span>
      {children}
      {error && (
        <span className="mt-1 block text-xs text-rose-600">{error}</span>
      )}
    </label>
  );
}

function ReviewSection({
  title,
  step,
  onEdit,
  rows,
}: {
  title: string;
  step: number;
  onEdit: (step: number) => void;
  rows: [string, string | ReactNode][];
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200">
      <header className="flex items-center justify-between bg-slate-50 px-4 py-3">
        <h3 className="text-sm font-bold text-slate-900">{title}</h3>
        <button
          type="button"
          onClick={() => onEdit(step)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
        >
          <Pencil size={13} /> Edit
        </button>
      </header>
      <dl className="grid gap-3 p-4 text-sm sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-slate-400">{label}</dt>
            <dd className="mt-1 break-words font-semibold text-slate-700">
              {value || "—"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ProfileSection({
  title,
  rows,
  compact = false,
}: {
  title: string;
  rows: [string, string | ReactNode][];
  compact?: boolean;
}) {
  const visibleRows = rows.filter(([, value]) => {
    if (value === null || value === undefined || value === false) return false;
    if (typeof value === "string") {
      const normalized = value.trim();
      return Boolean(normalized && normalized !== "—");
    }
    return true;
  });
  if (!visibleRows.length) return null;
  if (compact) {
    return (
      <section className="overflow-hidden border-b border-slate-200">
        <h3 className="border-y border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900">
          {title}
        </h3>
        <dl className="grid gap-x-8 px-1 text-sm sm:grid-cols-2">
          {visibleRows.map(([label, value]) => (
            <div key={label} className="min-w-0 border-b border-slate-100 py-2">
              <dt className="inline font-bold text-slate-800">{label}: </dt>
              <dd className="inline break-words text-slate-600">{value || "—"}</dd>
            </div>
          ))}
        </dl>
      </section>
    );
  }
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200">
      <h3 className="border-b bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900">
        {title}
      </h3>
      <dl className="grid gap-3 p-4 sm:grid-cols-2">
        {visibleRows.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-lg bg-slate-50 p-3">
            <dt className="text-xs text-slate-400">{label}</dt>
            <dd className="mt-1 break-words text-sm font-semibold text-slate-700">
              {value || "—"}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Admission() {
  const { person, loading: permissionLoading } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "mis");
  const canApproveAdmissions = hasAdmissionApprovalAccess(person);
  const [view, setView] = useState<"form" | "drafts" | "students" | "parents" | "tc">("form");
  const [step, setStep] = useState(1);
  const [data, setData] = useState<AdmissionFormData>(emptyAdmission);
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [parents, setParents] = useState<ParentGuardian[]>([]);
  const [drafts, setDrafts] = useState<AdmissionDraft[]>([]);
  const [dataSettings, setDataSettings] = useState<MisDataSettings>({
    buildings: defaultAdmissionBuildings,
    locations: [],
    nationalities: defaultAdmissionNationalities,
    schools: [],
    schoolClasses: defaultSchoolClasses,
    educationBoards: defaultEducationBoards,
    secularQualifications: defaultSecularQualifications,
    recQualifications: defaultRecQualifications,
    ageCriteria: defaultAdmissionAgeCriteria,
  });
  const [locations, setLocations] = useState<OnlineLocation[]>([
    { country: "Pakistan", cities: ["Karachi"] },
  ]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [locationsError, setLocationsError] = useState("");
  const [draftId, setDraftId] = useState("");
  const [editingStudentId, setEditingStudentId] = useState("");
  const [parentLookup, setParentLookup] = useState<ParentGuardian | null>(null);
  const [parentMessage, setParentMessage] = useState("");
  const [showSecondParent, setShowSecondParent] = useState(true);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [profilePhotoPreview, setProfilePhotoPreview] = useState("");
  const [profilePhotoBusy, setProfilePhotoBusy] = useState(false);
  const [profilePhotoMessage, setProfilePhotoMessage] = useState("");
  const [parentPhotoPreview, setParentPhotoPreview] = useState("");
  const [parentPhotoBusy, setParentPhotoBusy] = useState(false);
  const [parentPhotoMessage, setParentPhotoMessage] = useState("");
  const [preparedDocuments, setPreparedDocuments] = useState<Partial<Record<DocumentKind, PreparedDocument>>>({});
  const [documentBusyKind, setDocumentBusyKind] = useState<DocumentKind | null>(null);
  const [documentMessage, setDocumentMessage] = useState("");
  const [studentActionId, setStudentActionId] = useState("");
  const [tcIssueStudent, setTcIssueStudent] = useState<StudentAdmission | null>(null);
  const [tcIssueForm, setTcIssueForm] = useState({ tcNumber: "", destinationRec: "", reason: "" });
  const [tcRestoreStudent, setTcRestoreStudent] = useState<StudentAdmission | null>(null);
  const [tcRestoreReason, setTcRestoreReason] = useState("");
  const [warningStudentId, setWarningStudentId] = useState("");
  const [selectedStudent, setSelectedStudent] =
    useState<StudentAdmission | null>(null);
  const [selectedParent, setSelectedParent] = useState<ParentGuardian | null>(null);
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraMode | null>(null);
  const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
  const [cameraMessage, setCameraMessage] = useState("");
  const [imagePreview, setImagePreview] = useState<{
    url: string;
    alt: string;
  } | null>(null);
  const [parentSearch, setParentSearch] = useState("");
  const [parentClassFilter, setParentClassFilter] = useState("");
  const [parentSectionFilter, setParentSectionFilter] = useState("");
  const [parentSort, setParentSort] = useState<"name" | "class">("name");
  const [studentSearch, setStudentSearch] = useState("");
  const [studentImportRows, setStudentImportRows] = useState<AdmissionFormData[] | null>(null);
  const [studentImportBusy, setStudentImportBusy] = useState(false);
  const [studentClassFilter, setStudentClassFilter] = useState("");
  const [studentNationalityFilter, setStudentNationalityFilter] = useState("");
  const [studentGenderFilter, setStudentGenderFilter] = useState("");
  const [studentStatusFilter, setStudentStatusFilter] = useState("");
  const [studentSrinFilter, setStudentSrinFilter] = useState("");
  const [showStudentFilters, setShowStudentFilters] = useState(false);
  const [studentExcelRows, setStudentExcelRows] = useState<StudentExcelPreview[] | null>(null);
  const [studentExcelBusy, setStudentExcelBusy] = useState(false);
  const [srinComparisonRow, setSrinComparisonRow] = useState<StudentExcelPreview | null>(null);
  const [approvingStudent, setApprovingStudent] =
    useState<StudentAdmission | null>(null);
  const [approvalRemarks, setApprovalRemarks] = useState("");
  const profileCaptureInputRef = useRef<HTMLInputElement>(null);
  const profileUploadInputRef = useRef<HTMLInputElement>(null);
  const pendingProfilePhotoRef = useRef<Blob | null>(null);
  const localProfilePhotoUrlRef = useRef("");
  const parentCaptureInputRef = useRef<HTMLInputElement>(null);
  const parentUploadInputRef = useRef<HTMLInputElement>(null);
  const pendingParentPhotoRef = useRef<Blob | null>(null);
  const localParentPhotoUrlRef = useRef("");
  const preparedDocumentsRef = useRef<Partial<Record<DocumentKind, PreparedDocument>>>({});
  const selectedDocumentKindRef = useRef<DocumentKind>("bform");
  const documentCaptureInputRef = useRef<HTMLInputElement>(null);
  const documentUploadInputRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraCanvasRef = useRef<HTMLCanvasElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const studentImportInputRef = useRef<HTMLInputElement>(null);
  const studentExcelInputRef = useRef<HTMLInputElement>(null);

  const availableLocations = useMemo(() => {
    const merged = new Map<string, Set<string>>();
    [...locations, ...dataSettings.locations].forEach((location) => {
      const cities = merged.get(location.country) || new Set<string>();
      location.cities.forEach((city) => cities.add(city));
      merged.set(location.country, cities);
    });
    return [...merged.entries()]
      .map(([country, cities]) => ({ country, cities: [...cities].sort() }))
      .sort((a, b) => a.country.localeCompare(b.country));
  }, [dataSettings.locations, locations]);

  function updateDateOfBirth(dateOfBirth: string) {
    const ageParts = calculateAgeParts(dateOfBirth, todayInPakistan());
    const suggested = ageParts
      ? [...dataSettings.ageCriteria]
          .sort((a, b) => a.age - b.age)
          .filter((criterion) => criterion.age <= ageParts.years)
          .at(-1)
      : undefined;
    setData((current) => ({
      ...current,
      dateOfBirth,
      recClass: suggested?.className || "",
    }));
    setErrors((current) => {
      const next = { ...current };
      delete next.dateOfBirth;
      delete next.recClass;
      return next;
    });
  }

  useEffect(
    () =>
      subscribeAdmissionData(
        (value) => {
          setStudents(value.students.map((student) => ({
            ...student,
            firstName: formatPersonName(student.firstName),
            middleName: formatPersonName(student.middleName),
            lastName: formatPersonName(student.lastName),
            parentFullName: formatPersonName(student.parentFullName),
            secondaryParentFullName: formatPersonName(student.secondaryParentFullName),
            emergencyName: formatPersonName(student.emergencyName),
          })));
          setParents(value.parents.map((parent) => ({
            ...parent,
            fullName: formatPersonName(parent.fullName),
            emergencyName: formatPersonName(parent.emergencyName),
          })));
          setDrafts(value.drafts);
          setDataSettings(value.settings);
          setLoading(false);
        },
        (message) => {
          setError(message);
          setLoading(false);
        },
      ),
    [],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetch("https://countriesnow.space/api/v0.1/countries", {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("Location directory is unavailable.");
        return response.json() as Promise<{
          error: boolean;
          data: OnlineLocation[];
        }>;
      })
      .then((result) => {
        if (result.error || !Array.isArray(result.data))
          throw new Error("Location directory returned invalid data.");
        setLocations(
          result.data
            .map((item) => ({
              country: item.country,
              cities: [...new Set(item.cities || [])].sort(),
            }))
            .sort((a, b) => a.country.localeCompare(b.country)),
        );
        setLocationsError("");
      })
      .catch((reason) => {
        if (reason instanceof DOMException && reason.name === "AbortError")
          return;
        setLocationsError(
          "Online locations could not load. Pakistan and Karachi remain available.",
        );
      })
      .finally(() => setLocationsLoading(false));
    return () => controller.abort();
  }, []);

  useEffect(() => () => {
    if (localProfilePhotoUrlRef.current)
      URL.revokeObjectURL(localProfilePhotoUrlRef.current);
    if (localParentPhotoUrlRef.current)
      URL.revokeObjectURL(localParentPhotoUrlRef.current);
    Object.values(preparedDocumentsRef.current).forEach((document) => {
      if (document?.previewUrl) URL.revokeObjectURL(document.previewUrl);
    });
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  useEffect(() => {
    if (
      !selectedStudent &&
      !selectedParent &&
      !approvingStudent &&
      !tcIssueStudent &&
      !tcRestoreStudent &&
      !imagePreview &&
      !mobileSummaryOpen &&
      !cameraMode
    )
      return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [approvingStudent, cameraMode, imagePreview, mobileSummaryOpen, selectedParent, selectedStudent, tcIssueStudent, tcRestoreStudent]);

  useEffect(() => {
    if (!cameraMode) return;
    let cancelled = false;
    async function startCamera() {
      try {
        setCameraMessage("Opening camera...");
        cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: cameraFacing, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          await cameraVideoRef.current.play();
        }
        setCameraMessage("");
      } catch {
        setCameraMessage(
          "Camera could not open. Please allow camera permission or use Upload.",
        );
      }
    }
    void startCamera();
    return () => {
      cancelled = true;
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    };
  }, [cameraFacing, cameraMode]);

  function clearPreparedProfilePhoto() {
    pendingProfilePhotoRef.current = null;
    if (localProfilePhotoUrlRef.current) {
      URL.revokeObjectURL(localProfilePhotoUrlRef.current);
      localProfilePhotoUrlRef.current = "";
    }
    setProfilePhotoPreview("");
    setProfilePhotoMessage("");
  }

  function clearPreparedParentPhoto() {
    pendingParentPhotoRef.current = null;
    if (localParentPhotoUrlRef.current) {
      URL.revokeObjectURL(localParentPhotoUrlRef.current);
      localParentPhotoUrlRef.current = "";
    }
    setParentPhotoPreview("");
    setParentPhotoMessage("");
  }

  async function selectParentPhoto(file?: File) {
    if (!file || parentPhotoBusy) return;
    try {
      setError("");
      setParentPhotoBusy(true);
      setParentPhotoMessage("Compressing parent photo on this device...");
      const compressed = await compressHrPhoto(file);
      clearPreparedParentPhoto();
      pendingParentPhotoRef.current = compressed;
      localParentPhotoUrlRef.current = URL.createObjectURL(compressed);
      setParentPhotoPreview(localParentPhotoUrlRef.current);
      setParentPhotoMessage(
        `Parent photo ready (${Math.max(1, Math.round(compressed.size / 1024))} KB). It will upload only when admission is submitted.`,
      );
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Unable to prepare the parent photo.";
      setParentPhotoMessage(message);
      setError(message);
    } finally {
      setParentPhotoBusy(false);
      if (parentCaptureInputRef.current) parentCaptureInputRef.current.value = "";
      if (parentUploadInputRef.current) parentUploadInputRef.current.value = "";
    }
  }

  async function selectProfilePhoto(file?: File) {
    if (!file || profilePhotoBusy) return;
    try {
      setError("");
      setProfilePhotoBusy(true);
      setProfilePhotoMessage("Compressing photo on this device...");
      const compressed = await compressHrPhoto(file);
      clearPreparedProfilePhoto();
      pendingProfilePhotoRef.current = compressed;
      localProfilePhotoUrlRef.current = URL.createObjectURL(compressed);
      setProfilePhotoPreview(localProfilePhotoUrlRef.current);
      setProfilePhotoMessage(
        `Photo ready (${Math.max(1, Math.round(compressed.size / 1024))} KB). It will upload only when admission is submitted.`,
      );
    } catch (reason) {
      const message = reason instanceof Error
        ? reason.message
        : "Unable to prepare the photo.";
      setProfilePhotoMessage(message);
      setError(message);
    } finally {
      setProfilePhotoBusy(false);
      if (profileCaptureInputRef.current)
        profileCaptureInputRef.current.value = "";
      if (profileUploadInputRef.current)
        profileUploadInputRef.current.value = "";
    }
  }

  function clearPreparedDocuments() {
    Object.values(preparedDocumentsRef.current).forEach((document) => {
      if (document?.previewUrl) URL.revokeObjectURL(document.previewUrl);
    });
    preparedDocumentsRef.current = {};
    setPreparedDocuments({});
    setDocumentMessage("");
  }

  function removePreparedDocument(kind: DocumentKind) {
    const current = preparedDocumentsRef.current[kind];
    if (current?.previewUrl) URL.revokeObjectURL(current.previewUrl);
    const next = { ...preparedDocumentsRef.current };
    delete next[kind];
    preparedDocumentsRef.current = next;
    setPreparedDocuments(next);
  }

  async function selectAdmissionDocument(file?: File) {
    if (!file || documentBusyKind) return;
    const kind = selectedDocumentKindRef.current;
    try {
      setError("");
      setDocumentBusyKind(kind);
      setDocumentMessage(`Compressing ${documentLabels[kind]} on this device...`);
      const compressed = await compressHrPhoto(file);
      removePreparedDocument(kind);
      const prepared = {
        blob: compressed,
        previewUrl: URL.createObjectURL(compressed),
        size: compressed.size,
      };
      const next = { ...preparedDocumentsRef.current, [kind]: prepared };
      preparedDocumentsRef.current = next;
      setPreparedDocuments(next);
      setDocumentMessage(
        `${documentLabels[kind]} ready (${Math.max(1, Math.round(compressed.size / 1024))} KB). It will upload only when admission is submitted.`,
      );
    } catch (reason) {
      const message = reason instanceof Error
        ? reason.message
        : `Unable to prepare ${documentLabels[kind]}.`;
      setDocumentMessage(message);
      setError(message);
    } finally {
      setDocumentBusyKind(null);
      if (documentCaptureInputRef.current)
        documentCaptureInputRef.current.value = "";
      if (documentUploadInputRef.current)
        documentUploadInputRef.current.value = "";
    }
  }

  function chooseDocument(kind: DocumentKind, capture: boolean) {
    selectedDocumentKindRef.current = kind;
    if (capture) {
      openCamera({ target: "document", kind });
      return;
    }
    documentUploadInputRef.current?.click();
  }

  function openCamera(mode: CameraMode) {
    if (!navigator.mediaDevices?.getUserMedia) {
      if (mode.target === "profile") profileCaptureInputRef.current?.click();
      else if (mode.target === "parent") parentCaptureInputRef.current?.click();
      else {
        selectedDocumentKindRef.current = mode.kind;
        documentCaptureInputRef.current?.click();
      }
      return;
    }
    if (mode.target === "document") selectedDocumentKindRef.current = mode.kind;
    setCameraFacing(mode.target === "document" ? "environment" : "user");
    setCameraMessage("");
    setCameraMode(mode);
  }

  function switchCamera() {
    setCameraFacing((current) => current === "user" ? "environment" : "user");
  }

  function closeCamera() {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraMode(null);
    setCameraMessage("");
  }

  function captureCameraPhoto() {
    const video = cameraVideoRef.current;
    const canvas = cameraCanvasRef.current;
    if (!video || !canvas || !cameraMode) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob || !cameraMode) {
          setCameraMessage("Camera photo could not be captured. Please try again.");
          return;
        }
        const file = new File([blob], `admission-${cameraMode.target}-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        const mode = cameraMode;
        closeCamera();
        if (mode.target === "profile") void selectProfilePhoto(file);
        else if (mode.target === "parent") void selectParentPhoto(file);
        else {
          selectedDocumentKindRef.current = mode.kind;
          void selectAdmissionDocument(file);
        }
      },
      "image/jpeg",
      0.9,
    );
  }

  function updateField<K extends keyof AdmissionFormData>(
    key: K,
    value: AdmissionFormData[K],
  ) {
    setData((current) => {
      const formattedValue = personNameFields.includes(key) && typeof value === "string"
        ? formatPersonName(value)
        : value;
      const next = { ...current, [key]: formattedValue };
      if (current.emergencySameAsParent) {
        if (key === "parentFullName") next.emergencyName = String(formattedValue);
        if (key === "parentPrimaryMobile") next.emergencyNumber = String(formattedValue);
        if (key === "parentRelationship")
          next.emergencyRelationship = String(formattedValue);
      }
      return next;
    });
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function changeAdmissionType(admissionType: AdmissionType) {
    setData((current) => ({
      ...current,
      admissionType,
      previousRecName: admissionType === "new" ? "" : current.previousRecName,
      previousCity: admissionType === "transfer" ? current.previousCity : "",
      tcNumber: admissionType === "transfer" ? current.tcNumber : "",
      leavingDate: admissionType === "transfer" ? current.leavingDate : "",
      transferReason:
        admissionType === "transfer" ? current.transferReason : "",
      withoutTcReason: admissionType === "other" ? current.withoutTcReason : "",
      documents:
        admissionType === "transfer"
          ? current.documents || []
          : (current.documents || []).filter((document) => document.kind !== "tc"),
    }));
  }

  function selectParent(parent: ParentGuardian) {
    const relatedParentId = students
      .filter((student) => hasLinkedParent(student, parent.id))
      .flatMap((student) => student.parentIds || [])
      .find(
        (id) =>
          id !== parent.id && parents.some((candidate) => candidate.id === id),
      );
    const relatedParent = parents.find((candidate) => candidate.id === relatedParentId);
    setParentLookup(parent);
    setShowSecondParent(true);
    setParentMessage(
      relatedParent
        ? "Existing family found. Both parent records are ready to review."
        : "Existing parent selected. Details are ready to review.",
    );
    setData((current) => ({
      ...current,
      parentId: parent.id,
      parentPhotoUrl: parent.photoUrl || "",
      parentFullName: parent.fullName,
      parentRelationship: parent.relationship,
      parentInformationUnavailable: false,
      parentNic: formatNic(parent.nic),
      parentNicPending: false,
      parentPrimaryMobile: parent.primaryMobile,
      parentAlternateMobile: parent.alternateMobile,
      parentEmail: parent.email,
      parentReligiousQualification: parent.religiousQualification,
      parentSecularQualification: parent.secularQualification,
      parentOccupation: parent.occupation,
      building: parent.building,
      flatNumber: parent.flatNumber,
      block: parent.block,
      country: parent.country || "Pakistan",
      city: parent.city,
      emergencyName: parent.emergencyName,
      emergencyNumber: parent.emergencyNumber,
      emergencyRelationship: parent.emergencyRelationship,
      secondaryParentIds: relatedParent ? [relatedParent.id] : [],
      secondaryParentFullName: relatedParent?.fullName || "",
      secondaryParentRelationship: relatedParent?.relationship || (parent.relationship === "Mother" ? "Father" : "Mother"),
      secondaryParentInformationUnavailable: false,
      secondaryParentNic: relatedParent ? formatNic(relatedParent.nic) : "",
      secondaryParentPrimaryMobile: relatedParent?.primaryMobile || "",
      secondaryParentAlternateMobile: relatedParent?.alternateMobile || "",
      secondaryParentEmail: relatedParent?.email || "",
      secondaryParentReligiousQualification:
        relatedParent?.religiousQualification || "",
      secondaryParentSecularQualification:
        relatedParent?.secularQualification || "",
      secondaryParentOccupation: relatedParent?.occupation || "",
    }));
  }

  function addAdditionalGuardian() {
    setData((current) => ({
      ...current,
      additionalGuardians: [...(current.additionalGuardians || []), emptyAdditionalGuardian()],
    }));
  }

  function updateAdditionalGuardian<K extends keyof AdditionalAdmissionGuardian>(
    guardianId: string,
    key: K,
    value: AdditionalAdmissionGuardian[K],
  ) {
    setData((current) => ({
      ...current,
      additionalGuardians: (current.additionalGuardians || []).map((guardian) =>
        guardian.id === guardianId ? { ...guardian, [key]: value } : guardian,
      ),
    }));
  }

  function removeAdditionalGuardian(guardianId: string) {
    setData((current) => ({
      ...current,
      additionalGuardians: (current.additionalGuardians || []).filter((guardian) => guardian.id !== guardianId),
    }));
  }

  function rejectParentMatch() {
    setParentLookup(null);
    setShowSecondParent(true);
    setData((current) => ({
      ...current,
      parentId: "",
      parentPhotoUrl: "",
      parentNic: "",
      parentNicPending: false,
      parentFullName: "",
      parentRelationship: "Father",
      parentInformationUnavailable: false,
      parentPrimaryMobile: "",
      parentAlternateMobile: "",
      parentEmail: "",
      parentReligiousQualification: "",
      parentSecularQualification: "",
      parentOccupation: "",
      secondaryParentIds: [],
      secondaryParentFullName: "",
      secondaryParentRelationship: "Mother",
      secondaryParentInformationUnavailable: false,
      secondaryParentNic: "",
      secondaryParentPrimaryMobile: "",
      secondaryParentAlternateMobile: "",
      secondaryParentEmail: "",
      secondaryParentReligiousQualification: "",
      secondaryParentSecularQualification: "",
      secondaryParentOccupation: "",
      building: "",
      flatNumber: "",
      country: "Pakistan",
      city: "Karachi",
      emergencyName: "",
      emergencyNumber: "",
      emergencyRelationship: "",
    }));
    setParentMessage("Parent match was not selected. Enter the correct CNIC to check again.");
  }

  async function checkParent() {
    if (!data.parentNic.trim()) {
      setErrors((current) => ({
        ...current,
        parentNic: "Enter a parent/guardian NIC.",
      }));
      return;
    }
    try {
      setBusy(true);
      setParentMessage("");
      const parent = await findAdmissionParentByNic(data.parentNic);
      if (parent) {
        setParentLookup(parent);
        setParentMessage("Matching parent found. Confirm Yes to use this parent record.");
      }
      else {
        setParentLookup(null);
        setShowSecondParent(true);
        setData((current) => ({
          ...current,
          parentId: "",
          secondaryParentIds: [],
          secondaryParentFullName: "",
          secondaryParentRelationship: "",
          secondaryParentNic: "",
          secondaryParentPrimaryMobile: "",
          secondaryParentAlternateMobile: "",
          secondaryParentEmail: "",
          secondaryParentReligiousQualification: "",
          secondaryParentSecularQualification: "",
          secondaryParentOccupation: "",
        }));
        setParentMessage(
          "No matching parent found. Continue to add a new parent/guardian.",
        );
      }
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to check parent.",
      );
    } finally {
      setBusy(false);
    }
  }

  const linkedStudents = parentLookup
    ? students.filter((student) => student.parentIds?.includes(parentLookup.id))
    : [];

  function validate(targetStep: number) {
    const next: FieldErrors = {};
    const required = (key: keyof AdmissionFormData, message: string) => {
      const value = data[key];
      if (typeof value === "string" && !value.trim()) next[key] = message;
    };
    if (targetStep === 1) {
      required("admissionDate", "Admission date is required.");
      required("dateOfBirth", "Date of birth is required.");
      required("recName", "Religious Education Centre is required.");
      required("recClass", "REC class is required.");
      if (!data.srinPending)
        required("registrationNumber", "Enter the Registration Number / SIRN.");
      if (!data.srinPending && data.registrationNumber.trim()) {
        const duplicateStudent = students.find(
          (student) =>
            student.id !== editingStudentId &&
            normalizedSrin(student.normalizedSrin || student.registrationNumber) ===
              normalizedSrin(data.registrationNumber),
        );
        if (duplicateStudent)
          next.registrationNumber = duplicateSrinWarning(duplicateStudent);
      }
      if (data.admissionType === "transfer") {
        required("previousRecName", "Previous REC name is required.");
        required("tcNumber", "TC number is required.");
        required("transferReason", "Reason for transfer is required.");
      }
      if (data.admissionType === "other")
        required("withoutTcReason", "Reason without TC is required.");
    }
    if (targetStep === 2) {
      required("firstName", "First name is required.");
      required("middleName", "Middle name is required.");
      required("lastName", "Last name is required.");
      required("gender", "Gender is required.");
      required("nationality", "Nationality is required.");
      if (/afghan/i.test(data.nationality) && !data.familyNumberPending)
        required("familyNumber", "Family Number (BY Council) is required for Afghan nationality.");
      if (!data.bformPending)
        required("bform", "B-Form / Focus Number is required.");
      const normalizedBform = data.bform.replace(/\D/g, "");
      if (!data.bformPending && data.bform && normalizedBform.length !== 13)
        next.bform = "Enter a complete 13-digit B-Form / Focus Number.";
      else if (!data.bformPending && normalizedBform) {
        const duplicateStudent = students.find(
          (student) =>
            student.id !== editingStudentId &&
            student.bform?.replace(/\D/g, "") === normalizedBform,
        );
        if (duplicateStudent) {
          const matchedSIRN = duplicateStudent.srinStatus === "pending"
            ? "SIRN Pending"
            : `SIRN ${duplicateStudent.registrationNumber}`;
          const transferLabel = duplicateStudent.status === "TC"
            ? " · Transfer Student"
            : "";
          next.bform = `This B-Form / Focus Number is already assigned to ${duplicateStudent.firstName} ${duplicateStudent.lastName} · ${duplicateStudent.recClass || "Class not assigned"} · ${matchedSIRN}${transferLabel}.`;
        }
      }
      if (data.medicalOption === "details")
        required("medicalDetails", "Add the medical condition or allergy.");
    }
    if (targetStep === 3) {
      const parentRoles = [data.parentRelationship, data.secondaryParentRelationship];
      if (!parentRoles.includes("Father"))
        next.parentRelationship = "Add the student's father, or mark his information unavailable.";
      if (!parentRoles.includes("Mother"))
        next.secondaryParentRelationship = "Add the student's mother, or mark her information unavailable.";
      if (data.parentRelationship === data.secondaryParentRelationship)
        next.secondaryParentRelationship = `Select ${data.parentRelationship === "Father" ? "Mother" : "Father"} for this parent.`;

      const validateParentSlot = (
        prefix: "parent" | "secondaryParent",
        relationship: string,
        unavailable: boolean,
        fullName: string,
        nic: string,
        mobile: string,
        nicPending = false,
      ) => {
        const relationshipKey = prefix === "parent" ? "parentRelationship" : "secondaryParentRelationship";
        const nameKey = prefix === "parent" ? "parentFullName" : "secondaryParentFullName";
        const nicKey = prefix === "parent" ? "parentNic" : "secondaryParentNic";
        const mobileKey = prefix === "parent" ? "parentPrimaryMobile" : "secondaryParentPrimaryMobile";
        if (!relationship) next[relationshipKey] = "Select Mother or Father.";
        if (unavailable) return;
        if (!fullName.trim()) next[nameKey] = `${relationship || "Parent"} full name is required.`;
        if (!nicPending && !nic.trim()) next[nicKey] = `${relationship || "Parent"} CNIC is required.`;
        else if (!nicPending && importDigits(nic).length !== 13)
          next[nicKey] = "Enter a complete 13-digit CNIC or mark the information unavailable.";
        if (!mobile.trim()) next[mobileKey] = `${relationship || "Parent"} mobile number is required.`;
      };
      validateParentSlot("parent", data.parentRelationship, Boolean(data.parentInformationUnavailable), data.parentFullName, data.parentNic, data.parentPrimaryMobile, data.parentNicPending);
      validateParentSlot("secondaryParent", data.secondaryParentRelationship, Boolean(data.secondaryParentInformationUnavailable), data.secondaryParentFullName, data.secondaryParentNic, data.secondaryParentPrimaryMobile);
      (data.additionalGuardians || []).forEach((guardian) => {
        if (guardian.informationUnavailable) return;
        if (!guardian.fullName.trim()) next[`additionalGuardian:${guardian.id}:fullName`] = "Guardian full name is required.";
        if (!guardian.relationship.trim()) next[`additionalGuardian:${guardian.id}:relationship`] = "Select the guardian's relationship.";
        if (!guardian.nicPending && !guardian.nic.trim()) next[`additionalGuardian:${guardian.id}:nic`] = "Guardian CNIC is required.";
        else if (!guardian.nicPending && importDigits(guardian.nic).length !== 13)
          next[`additionalGuardian:${guardian.id}:nic`] = "Enter a complete 13-digit CNIC.";
        if (!guardian.primaryMobile.trim()) next[`additionalGuardian:${guardian.id}:primaryMobile`] = "Guardian mobile number is required.";
      });
    }
    if (targetStep === 4) {
      required("building", "Building/Society is required.");
      required("flatNumber", "Flat number is required.");
      required("country", "Country is required.");
      required("city", "City is required.");
      required("emergencyName", "Emergency contact name is required.");
      required("emergencyNumber", "Emergency contact number is required.");
      required("emergencyRelationship", "Emergency relationship is required.");
    }
    if (targetStep === 2) {
      if (data.attendingSecularSchool) {
        required("schoolName", "School/institute name is required.");
        required("schoolClass", "Current class/grade is required.");
      }
    }
    return next;
  }

  function goNext() {
    const nextErrors = validate(step);
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setError("Please complete the highlighted required fields.");
      return;
    }
    setError("");
    setStep((current) => Math.min(steps.length, current + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function removeSavedDocument(kind: DocumentKind) {
    setData((current) => ({
      ...current,
      documents: current.documents.filter((document) => document.kind !== kind),
    }));
  }

  async function saveDraft() {
    if (!canWrite) return;
    try {
      setBusy(true);
      setError("");
      // Upload the already-compressed blobs before saving the draft. Firebase
      // Realtime Database should only keep URLs, not base64 image data.
      let draftData: AdmissionFormData = {
        ...data,
        profilePhotoUrl: normalizePrivateStorageReference(data.profilePhotoUrl),
        parentPhotoUrl: normalizePrivateStorageReference(data.parentPhotoUrl),
        documents: (data.documents || []).map((document) => ({ ...document, url: normalizePrivateStorageReference(document.url) })),
      };
      // The pending key is stable; the first saved draft ID is used on later saves.
      const uploadKey = draftId || "draft-pending";
      if (pendingProfilePhotoRef.current) {
        const uploaded = await uploadHrPhotoToFirebase({
          file: pendingProfilePhotoRef.current,
          fileName: `${uploadKey}-student`,
          folder: "admission-photos",
        });
        draftData = { ...draftData, profilePhotoUrl: uploaded.path };
        clearPreparedProfilePhoto();
      }
      if (pendingParentPhotoRef.current) {
        const uploaded = await uploadHrPhotoToFirebase({
          file: pendingParentPhotoRef.current,
          fileName: `${uploadKey}-parent`,
          folder: "admission-photos",
        });
        draftData = { ...draftData, parentPhotoUrl: uploaded.path };
        clearPreparedParentPhoto();
      }
      for (const [kind, prepared] of Object.entries(preparedDocumentsRef.current)) {
        if (!prepared) continue;
        const uploaded = await uploadHrPhotoToFirebase({
          file: prepared.blob,
          fileName: `${uploadKey}-${kind}`,
          folder: "admission-documents",
        });
        draftData = {
          ...draftData,
          documents: [
            ...(draftData.documents || []).filter((document) => document.kind !== kind),
            {
              kind: kind as DocumentKind,
              url: uploaded.path,
              name: `${kind}.webp`,
              type: "image/webp",
              size: uploaded.size,
            },
          ],
        };
      }
      clearPreparedDocuments();
      if (draftData !== data) setData(draftData);
      const id = await saveAdmissionDraft(draftData, draftId || undefined);
      setDraftId(id);
      setNotice("Admission draft saved successfully.");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to save draft.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function completeAdmission() {
    if (!canWrite || busy) return;
    const validationSteps = editingStudentId
      ? [step]
      : Array.from({ length: steps.length - 1 }, (_, index) => index + 1);
    for (const target of validationSteps) {
      const nextErrors = validate(target);
      if (Object.keys(nextErrors).length) {
        setStep(target);
        setErrors(nextErrors);
        setError(
          editingStudentId
            ? "Please correct the highlighted field on this page."
            : "Please complete the highlighted required fields before submission.",
        );
        return;
      }
    }
    const uploadedDuringAttempt: string[] = [];
    try {
      setBusy(true);
      setError("");
      const submittedAt = currentTimestamp();
      let submittedData: AdmissionFormData = {
        ...data,
        profilePhotoUrl: normalizePrivateStorageReference(data.profilePhotoUrl),
        parentPhotoUrl: normalizePrivateStorageReference(data.parentPhotoUrl),
        documents: Array.isArray(data.documents) ? data.documents : [],
        secondaryParentIds: Array.isArray(data.secondaryParentIds) ? data.secondaryParentIds : [],
      };
      submittedData.documents = submittedData.documents.map((document) => ({ ...document, url: normalizePrivateStorageReference(document.url) }));
      if (pendingProfilePhotoRef.current) {
        setProfilePhotoBusy(true);
        setProfilePhotoMessage("Uploading compressed student photo...");
        const identity = [data.bform, data.firstName, data.lastName]
          .filter(Boolean)
          .join("-")
          .replace(/[^a-zA-Z0-9_-]+/g, "-")
          .replace(/-+/g, "-")
          .replace(/^-|-$/g, "");
        const uploaded = await uploadHrPhotoToFirebase({
          file: pendingProfilePhotoRef.current,
          fileName: `Admission-${identity || "Student"}-${submittedAt}`,
          folder: "admission-photos",
        });
        uploadedDuringAttempt.push(uploaded.path);
        submittedData = { ...submittedData, profilePhotoUrl: uploaded.path };
        setProfilePhotoMessage(
          `Student photo uploaded (${Math.max(1, Math.round(uploaded.size / 1024))} KB).`,
        );
      }
      if (pendingParentPhotoRef.current) {
        setParentPhotoBusy(true);
        setParentPhotoMessage("Uploading compressed parent photo...");
        const identity = [data.parentNic, data.parentFullName]
          .filter(Boolean)
          .join("-")
          .replace(/[^a-zA-Z0-9_-]+/g, "-")
          .replace(/-+/g, "-")
          .replace(/^-|-$/g, "");
        const uploaded = await uploadHrPhotoToFirebase({
          file: pendingParentPhotoRef.current,
          fileName: `Parent-${identity || "Guardian"}-${submittedAt}`,
          folder: "admission-photos",
        });
        uploadedDuringAttempt.push(uploaded.path);
        submittedData = { ...submittedData, parentPhotoUrl: uploaded.path };
        setParentPhotoMessage(
          `Parent photo uploaded (${Math.max(1, Math.round(uploaded.size / 1024))} KB).`,
        );
      }
      const stagedDocuments = Object.entries(preparedDocumentsRef.current) as [DocumentKind, PreparedDocument][];
      if (stagedDocuments.length) {
        setDocumentMessage("Uploading compressed admission documents...");
        const uploadedDocuments: AdmissionDocument[] = [];
        for (const [index, [kind, prepared]] of stagedDocuments.entries()) {
          const uploaded = await uploadHrPhotoToFirebase({
            file: prepared.blob,
            fileName: `Admission-${kind}-${submittedAt}-${index + 1}`,
            folder: "admission-documents",
          });
          uploadedDuringAttempt.push(uploaded.path);
          uploadedDocuments.push({
            kind,
            name: documentLabels[kind],
            type: "image/webp",
            size: uploaded.size,
            url: uploaded.path,
          });
        }
        const replacedKinds = new Set(uploadedDocuments.map((document) => document.kind));
        submittedData = {
          ...submittedData,
          documents: [
            ...submittedData.documents.filter((document) => !replacedKinds.has(document.kind)),
            ...uploadedDocuments,
          ],
        };
        setDocumentMessage(`${uploadedDocuments.length} document image(s) uploaded.`);
      }
      const studentId = editingStudentId
        ? editingStudentId
        : await submitAdmission(submittedData, draftId || undefined);
      if (editingStudentId) {
        await updateStudentAdmission(editingStudentId, submittedData);
      }
      const existingStudent = editingStudentId
        ? students.find((student) => student.id === editingStudentId)
        : null;
      const supersededUrls = existingStudent
        ? Array.from(
            new Set(
              [
                existingStudent.profilePhotoUrl !== submittedData.profilePhotoUrl
                  ? existingStudent.profilePhotoUrl
                  : "",
                existingStudent.parentPhotoUrl !== submittedData.parentPhotoUrl
                  ? existingStudent.parentPhotoUrl
                  : "",
                ...(existingStudent.documents || [])
                  .filter(
                    (oldDocument) =>
                      !submittedData.documents.some(
                        (newDocument) =>
                          newDocument.kind === oldDocument.kind &&
                          newDocument.url === oldDocument.url,
                      ),
                  )
                  .map((document) => document.url),
              ].filter(Boolean),
            ),
          )
        : [];
      const cleanupResults = await Promise.allSettled(
        supersededUrls.map((url) => deleteFirebaseUpload(url)),
      );
      const cleanupFailures = cleanupResults.filter(
        (result) => result.status === "rejected",
      ).length;
      setNotice(
        editingStudentId
          ? `Student information updated successfully.${cleanupFailures ? ` ${cleanupFailures} replaced file(s) need administrator cleanup.` : ""}`
          : "Student admission submitted and is pending approval.",
      );
      setSelectedStudent({
        ...submittedData,
        id: studentId,
        normalizedBform: data.bformPending
          ? ""
          : data.bform.replace(/\D/g, ""),
        normalizedSrin: data.srinPending ? "" : data.registrationNumber,
        srinStatus: data.srinPending ? "pending" : "assigned",
        parentIds: [data.parentId, ...data.secondaryParentIds].filter(Boolean),
        status: editingStudentId
          ? students.find((student) => student.id === editingStudentId)?.status || "Pending"
          : "Pending",
        createdAt: submittedAt,
        updatedAt: submittedAt,
        createdByUid: "",
      });
      setData(emptyAdmission());
      setShowSecondParent(true);
      clearPreparedProfilePhoto();
      clearPreparedParentPhoto();
      clearPreparedDocuments();
      setDraftId("");
      setEditingStudentId("");
      setStep(1);
    } catch (reason) {
      await Promise.allSettled(
        uploadedDuringAttempt.map((url) => deleteFirebaseUpload(url)),
      );
      let message = reason instanceof Error
        ? reason.message
        : "Unable to submit admission.";
      if (message.includes("storage/unauthorized"))
        message = "Student photo upload was blocked. Please sign in again or contact the REC administrator.";
      else if (message.includes("storage/quota-exceeded"))
        message = "Firebase Storage quota has been exceeded. Photo uploads are paused.";
      else if (message.includes("storage/retry-limit-exceeded"))
        message = "Student photo upload could not finish. Check the internet connection and try again.";
      setProfilePhotoMessage(message);
      setError(message);
    } finally {
      setBusy(false);
      setProfilePhotoBusy(false);
      setParentPhotoBusy(false);
      setDocumentBusyKind(null);
    }
  }

  function resumeDraft(draft: AdmissionDraft) {
    clearPreparedProfilePhoto();
    clearPreparedParentPhoto();
    clearPreparedDocuments();
    setData({
      ...emptyAdmission(),
      ...draft.data,
      documents: Array.isArray(draft.data.documents) ? draft.data.documents : [],
      secondaryParentIds: Array.isArray(draft.data.secondaryParentIds) ? draft.data.secondaryParentIds : [],
      additionalGuardians: Array.isArray(draft.data.additionalGuardians) ? draft.data.additionalGuardians : [],
    });
    setShowSecondParent(true);
    setDraftId(draft.id);
    setEditingStudentId("");
    setStep(1);
    setView("form");
    setNotice("Draft loaded. Continue where you left off.");
    setError("");
  }

  function resetForm() {
    clearPreparedProfilePhoto();
    clearPreparedParentPhoto();
    clearPreparedDocuments();
    setData(emptyAdmission());
    setShowSecondParent(true);
    setDraftId("");
    setEditingStudentId("");
    setStep(1);
    setParentLookup(null);
    setParentMessage("");
    setErrors({});
    setError("");
    setMobileSummaryOpen(false);
  }

  function editStudent(student: StudentAdmission) {
    clearPreparedProfilePhoto();
    clearPreparedParentPhoto();
    clearPreparedDocuments();
    setData({
      ...emptyAdmission(),
      ...student,
      documents: Array.isArray(student.documents) ? student.documents : [],
      secondaryParentIds: Array.isArray(student.secondaryParentIds) ? student.secondaryParentIds : [],
      additionalGuardians: Array.isArray(student.additionalGuardians) ? student.additionalGuardians : [],
    });
    setShowSecondParent(true);
    setEditingStudentId(student.id);
    setDraftId("");
    setSelectedStudent(null);
    setParentLookup(null);
    setParentMessage("");
    setErrors({});
    setError("");
    setNotice("Student record opened for editing.");
    setStep(1);
    setView("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function toggleStudentStatus(student: StudentAdmission) {
    if (!canWrite || student.status === "Pending" || studentActionId) return;
    const nextStatus = student.status === "Active" ? "Not Active" : "Active";
    const confirmation = window.prompt(
      `Change ${student.firstName} ${student.lastName} to ${nextStatus}?\n\nType ACTIVE to confirm.`,
    );
    if (confirmation === null) return;
    if (confirmation.trim().toUpperCase() !== "ACTIVE") {
      setError("Status was not changed. Type ACTIVE exactly to confirm.");
      return;
    }
    try {
      setStudentActionId(student.id);
      setError("");
      await updateStudentAdmissionStatus(student.id, nextStatus);
      setSelectedStudent((current) =>
        current?.id === student.id ? { ...current, status: nextStatus } : current,
      );
      setNotice(`${student.firstName} ${student.lastName} marked ${nextStatus}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update student status.");
    } finally {
      setStudentActionId("");
    }
  }

  async function approveAdmission() {
    if (!approvingStudent || !person || !canApproveAdmissions || studentActionId) return;
    if (!approvalRemarks.trim()) {
      setError("Approval remarks are required.");
      return;
    }
    try {
      setStudentActionId(approvingStudent.id);
      setError("");
      await approveStudentAdmission(approvingStudent.id, approvalRemarks, person);
      const approved = {
        ...approvingStudent,
        status: "Active" as const,
        approvalRemarks: approvalRemarks.trim(),
        approvedAt: Date.now(),
        approvedByUid: person.authUid || "",
        approvedByName: person.name,
        approvedByPosition: person.position,
      };
      setSelectedStudent((current) => current?.id === approved.id ? approved : current);
      setApprovingStudent(null);
      setApprovalRemarks("");
      setNotice(`${approved.firstName} ${approved.lastName} admission approved.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to approve admission.");
    } finally {
      setStudentActionId("");
    }
  }

  function moveToTc(student: StudentAdmission) {
    if (!person?.lead || studentActionId) return;
    setError("");
    setTcIssueForm({ tcNumber: "", destinationRec: "", reason: "" });
    setTcIssueStudent(student);
  }

  function editTcInformation(student: StudentAdmission) {
    if (!person?.lead || studentActionId) return;
    setError("");
    setTcIssueForm({
      tcNumber: student.issuedTcNumber || "",
      destinationRec: student.tcDestinationRec || "",
      reason: student.tcIssueReason || "",
    });
    setTcIssueStudent(student);
  }

  async function issueTransferCertificate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tcIssueStudent || !person?.lead || studentActionId) return;
    const details = {
      tcNumber: tcIssueForm.tcNumber.trim(),
      destinationRec: tcIssueForm.destinationRec.trim(),
      reason: tcIssueForm.reason.trim(),
    };
    if (!details.tcNumber || !details.destinationRec || !details.reason) {
      setError("TC number, destination REC, and reason are required.");
      return;
    }
    try {
      setStudentActionId(tcIssueStudent.id);
      setError("");
      const editingTc = tcIssueStudent.status === "TC";
      if (editingTc) {
        await updateStudentTcInformation(tcIssueStudent.id, person, details);
      } else {
        await moveStudentToTc(tcIssueStudent.id, person, details);
      }
      const updatedTcStudent = {
        ...tcIssueStudent,
        status: "TC" as const,
        issuedTcNumber: details.tcNumber,
        tcDestinationRec: details.destinationRec,
        tcIssueReason: details.reason,
      };
      setStudents((current) => current.map((student) => student.id === tcIssueStudent.id ? updatedTcStudent : student));
      setSelectedStudent((current) => current?.id === tcIssueStudent.id ? updatedTcStudent : current);
      setTcIssueStudent(null);
      setNotice(editingTc
        ? `TC information updated for ${tcIssueStudent.firstName} ${tcIssueStudent.lastName}.`
        : `${tcIssueStudent.firstName} ${tcIssueStudent.lastName} moved to TC Students.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to move student to TC.");
    } finally {
      setStudentActionId("");
    }
  }

  function requestRestoreTcStudent(student: StudentAdmission) {
    if (!person?.lead || studentActionId) return;
    setError("");
    setTcRestoreReason("");
    setTcRestoreStudent(student);
  }

  async function restoreTcStudent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!tcRestoreStudent || !person?.lead || studentActionId) return;
    const reason = tcRestoreReason.trim();
    if (!reason) {
      setError("Please enter a reason for restoring this student.");
      return;
    }
    try {
      setStudentActionId(tcRestoreStudent.id);
      setError("");
      await restoreStudentFromTc(tcRestoreStudent.id, person, reason);
      const restoredStudent = {
        ...tcRestoreStudent,
        status: "Active" as const,
        restoredFromTcAt: Date.now(),
        restoredFromTcByUid: person.authUid,
        restoredFromTcByName: person.name,
        tcRestoreReason: reason,
      };
      setStudents((current) => current.map((student) => student.id === tcRestoreStudent.id ? restoredStudent : student));
      setSelectedStudent((current) => current?.id === tcRestoreStudent.id ? restoredStudent : current);
      setTcRestoreStudent(null);
      setNotice(`${tcRestoreStudent.firstName} ${tcRestoreStudent.lastName} restored as Active.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to restore student.");
    } finally {
      setStudentActionId("");
    }
  }

  async function permanentlyDeleteTcStudent(student: StudentAdmission) {
    if (!person?.lead || student.status !== "TC" || studentActionId) return;
    const confirmed = window.confirm(
      `Permanently delete ${student.firstName} ${student.lastName}? This cannot be recovered. A linked parent will be deleted only when no other child is connected to that parent.`,
    );
    if (!confirmed) return;
    try {
      setStudentActionId(student.id);
      setError("");
      const result = await deleteStudentAdmission(student, person);
      const deletionResults = await Promise.allSettled(
        result.fileUrls.map((url) => deleteFirebaseUpload(url)),
      );
      const failedUrls = result.fileUrls.filter(
        (_, index) => deletionResults[index]?.status === "rejected",
      );
      const retryResults = await Promise.allSettled(
        failedUrls.map((url) => deleteFirebaseUpload(url)),
      );
      const remainingFileFailures = retryResults.filter(
        (attempt) => attempt.status === "rejected",
      ).length;
      setSelectedStudent(null);
      setNotice(
        `${student.firstName} ${student.lastName} permanently deleted.${result.orphanParentCount ? ` ${result.orphanParentCount} parent record(s) with no remaining children were also deleted.` : " Linked parent records were kept because another child is connected."}${remainingFileFailures ? ` Warning: ${remainingFileFailures} stored file(s) could not be removed and require administrator cleanup.` : " All linked stored files were removed."}`,
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to permanently delete this TC student.");
    } finally {
      setStudentActionId("");
    }
  }

  function downloadStudentData() {
    const fields: [string, keyof AdmissionFormData][] = [
      ["Student ID", "firstName"], ["Registration Number", "registrationNumber"], ["First Name", "firstName"],
      ["Middle Name", "middleName"], ["Last Name", "lastName"], ["Gender", "gender"], ["Date of Birth", "dateOfBirth"],
      ["Nationality", "nationality"], ["Family Number (BY Council)", "familyNumber"], ["B-Form", "bform"], ["Admission Date", "admissionDate"], ["Class", "recClass"],
      ["Section", "recSection"], ["Parent Name", "parentFullName"], ["Parent NIC", "parentNic"], ["Parent Mobile", "parentPrimaryMobile"],
      ["Parent Email", "parentEmail"], ["Building", "building"], ["Flat Number", "flatNumber"], ["Block", "block"],
      ["Country", "country"], ["City", "city"], ["Status", "firstName"],
    ];
    const headers = fields.map(([label]) => label);
    const rows = [headers.join(","), ...students.map((student) => fields.map(([label, key]) => admissionCsvCell(label === "Student ID" ? student.id : label === "Status" ? student.status : student[key])).join(","))];
    const url = URL.createObjectURL(new Blob([`\uFEFF${rows.join("\r\n")}`], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `REC-Students-${new Date().toISOString().slice(0, 10)}.csv`; anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function printStudentAdmissionReport(student: StudentAdmission) {
    const reportWindow = window.open("", "_blank", "width=900,height=900");
    if (!reportWindow) {
      setError("Please allow pop-ups to create the student PDF report.");
      return;
    }
    let secureProfilePhoto = "";
    if (student.profilePhotoUrl) {
      try {
        secureProfilePhoto = await getPrivateStorageObjectUrl(student.profilePhotoUrl);
      } catch {
        secureProfilePhoto = "";
      }
    }
    const escapeHtml = (value: unknown) => String(value ?? "—")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/\"/g, "&quot;")
      .replace(/'/g, "&#039;");
    const warnings = studentWarnings(student);
    const requiredWarnings = warnings.filter((warning) => !isLowLevelWarning(warning));
    const lowLevelWarnings = warnings.filter(isLowLevelWarning);
    const studentFields: [string, unknown][] = [
      ["Student Name", [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ")],
      ["SIRN", student.srinStatus === "pending" ? "SIRN Pending" : student.registrationNumber],
      ["Admission Date", student.admissionDate],
      ["Admission Type", admissionTypeLabel(student.admissionType)],
      ["Class", student.recClass],
      ["Section", student.recSection],
      ["Gender", student.gender],
      ["Date of Birth", student.dateOfBirth],
      ["Age", calculateAgeOnDate(student.dateOfBirth, todayInPakistan())],
      ["Nationality", student.nationality],
      ["Family Number", /afghan/i.test(student.nationality) ? (student.familyNumberPending ? "Pending" : student.familyNumber) : "Not applicable for Pakistani students"],
      ["B-Form / Focus Number", student.bformPending ? "Pending" : formatNic(student.bform)],
    ];
    const guardianFields: [string, unknown][] = [
      [`${student.parentRelationship || "Parent"} Name`, student.parentFullName],
      [`${student.parentRelationship || "Parent"} CNIC`, student.parentNicPending ? "Pending" : formatNic(student.parentNic)],
      [`${student.parentRelationship || "Parent"} Mobile`, student.parentPrimaryMobile],
      ["Building / Society", student.building],
      ["Flat Number", student.flatNumber],
      ["Country", student.country],
      ["City", student.city],
      ["Emergency Contact", student.emergencyName],
      ["Emergency Number", student.emergencyNumber],
      ["Emergency Relationship", student.emergencyRelationship],
    ];
    (student.additionalGuardians || []).forEach((guardian, index) => {
      guardianFields.push([`Additional Guardian ${index + 1}`, guardian.informationUnavailable
        ? "Information unavailable"
        : [guardian.fullName, guardian.relationship, guardian.nicPending ? "CNIC pending" : formatNic(guardian.nic), guardian.primaryMobile].filter(Boolean).join(" · ")]);
    });
    const educationFields: [string, unknown][] = [
      ["REC", student.recName],
      ["Secular School", student.attendingSecularSchool ? student.schoolName : "No"],
      ["School Class", student.schoolClass],
    ];
    const renderSection = (title: string, fields: [string, unknown][]) => `<section class="report-section"><h2>${escapeHtml(title)}</h2><div class="info-grid">${fields.map(([label, value]) => `<div class="field"><span class="field-label">${escapeHtml(label)}</span><strong class="${value ? "" : "missing"}">${escapeHtml(value || "Missing")}</strong></div>`).join("")}</div></section>`;
    const warningList = (items: string[]) => items.length ? `<ul>${items.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("")}</ul>` : "<p>None</p>";
    const photo = secureProfilePhoto
      ? `<img class="student-photo" src="${escapeHtml(secureProfilePhoto)}" alt="Student profile photo" />`
      : `<div class="student-photo photo-missing">No photo</div>`;
    const tcInformation = student.status === "TC"
      ? `<section class="tc-banner"><h2>Transfer Certificate Issued</h2><div><span>TC Number</span><strong>${escapeHtml(student.issuedTcNumber)}</strong></div><div><span>Going to REC</span><strong>${escapeHtml(student.tcDestinationRec)}</strong></div><div><span>Reason for TC</span><strong>${escapeHtml(student.tcIssueReason)}</strong></div><div><span>Currently Studying In (REC Class)</span><strong>${escapeHtml(student.recClass)}</strong></div></section>`
      : "";
    const styles = `
      *{box-sizing:border-box}body{max-width:980px;margin:32px auto;padding:0 24px;color:#172033;font:13px Arial,sans-serif;line-height:1.45}
      .report-header{display:flex;align-items:center;gap:18px;padding:0 0 18px;border-bottom:2px solid #1d4ed8;margin-bottom:18px}.student-photo{width:88px;height:104px;border:1px solid #dbe3ef;border-radius:12px;object-fit:cover;background:#f8fafc}.photo-missing{display:grid;place-items:center;color:#be123c;font-size:11px;font-weight:bold;text-align:center}
      h1{font-size:24px;line-height:1.2;margin:0 0 8px;color:#102c5c}.identity{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.status{display:inline-flex;padding:4px 10px;border:1px solid #bfdbfe;border-radius:999px;background:#eff6ff;color:#1d4ed8;font-size:11px;font-weight:bold}.muted{margin:6px 0 0;color:#64748b}
      .tc-banner{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px 18px;margin:0 0 20px;padding:14px 16px;border:1px solid #fecdd3;border-radius:12px;background:#fff1f2;color:#881337;break-inside:avoid}.tc-banner h2{grid-column:1/-1;margin:0;color:#be123c;font-size:14px;text-transform:uppercase;letter-spacing:.06em}.tc-banner span,.field-label{display:block;margin-bottom:4px;color:#64748b;font-size:11px}.tc-banner strong{display:block;overflow-wrap:anywhere;color:#881337;font-size:13px}
      .report-section{margin:0 0 16px;border:1px solid #dbe3ef;border-radius:12px;overflow:hidden;break-inside:avoid}.report-section h2{margin:0;padding:9px 12px;border-bottom:1px solid #dbe3ef;background:#f8fafc;color:#102c5c;font-size:14px}.info-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:22px;padding:3px 12px}.field{min-width:0;padding:8px 0;border-bottom:1px solid #edf1f6}.field strong{display:block;overflow-wrap:anywhere;font-size:12px;font-weight:600;color:#1e293b}.missing{color:#be123c!important}
      .warning-title{margin:22px 0 10px;color:#102c5c;font-size:16px}.required,.low{margin:8px 0;padding:12px;border-radius:10px}.required{background:#fff1f2;border:1px solid #fecdd3;color:#9f1239}.low{background:#fffbeb;border:1px solid #fde68a;color:#92400e}ul{margin:5px 0 0;padding-left:20px}footer{margin-top:24px;padding-top:10px;border-top:1px solid #dbe3ef;color:#64748b;font-size:10px}
      @media(max-width:620px){body{margin:16px auto;padding:0 14px}.tc-banner{grid-template-columns:1fr}.report-header{align-items:flex-start}.student-photo{width:68px;height:82px}.info-grid{grid-template-columns:1fr}}
      @media print{body{margin:0 auto;padding:0 10px}.report-section,.tc-banner{break-inside:avoid}footer{margin-top:16px}}
    `;
    const reportHtml = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Student Admission Report - ${escapeHtml(student.firstName)} ${escapeHtml(student.lastName)}</title><style>${styles}</style></head><body><div class="report-header">${photo}<div><h1>Student Admission Report</h1><div class="identity"><strong>${escapeHtml([student.firstName, student.middleName, student.lastName].filter(Boolean).join(" "))}</strong><span class="status">${escapeHtml(student.status)}</span></div><p class="muted">SIRN ${escapeHtml(student.srinStatus === "pending" ? "Pending" : student.registrationNumber)} · Generated ${escapeHtml(new Date().toLocaleString("en-PK"))}</p></div></div>${tcInformation}${renderSection("Student & Admission Details", studentFields)}${renderSection("Parent & Emergency Contact", guardianFields)}${renderSection("Education", educationFields)}<h2 class="warning-title">Missing or Incorrect Information</h2>${requiredWarnings.length ? `<div class="required"><strong>Required — fix before approval</strong>${warningList(requiredWarnings)}</div>` : "<p>All required information detected.</p>"}${lowLevelWarnings.length ? `<div class="low"><strong>Low-level — approval is allowed</strong>${warningList(lowLevelWarnings)}</div>` : ""}<footer>Use the browser print dialog and choose “Save as PDF”.</footer></body></html>`;
    reportWindow.document.write(reportHtml);
    reportWindow.document.close();
    reportWindow.focus();
    const images = Array.from(reportWindow.document.images);
    Promise.all(images.map((image) => image.complete ? Promise.resolve() : new Promise<void>((resolve) => {
      image.onload = () => resolve();
      image.onerror = () => resolve();
    }))).then(() => reportWindow.print());
  }

  async function previewStudentImport(file?: File) {
    if (!file) return;
    try {
      setStudentImportBusy(true); setError("");
      const rows = parseAdmissionCsv(await file.text()); const headers = rows[0] || [];
      const byId = new Map(students.map((student) => [student.id, student])); const changes: AdmissionFormData[] = [];
      for (const values of rows.slice(1)) {
        const row = Object.fromEntries(headers.map((header, i) => [header.trim(), values[i] || ""]));
        const student = byId.get(String(row["Student ID"] || "").trim());
        if (!student) continue;
        const next = { ...student } as AdmissionFormData;
        const map: Record<string, keyof AdmissionFormData> = { "Registration Number": "registrationNumber", "First Name": "firstName", "Middle Name": "middleName", "Last Name": "lastName", Gender: "gender", "Date of Birth": "dateOfBirth", Nationality: "nationality", "Family Number (BY Council)": "familyNumber", "B-Form": "bform", "Admission Date": "admissionDate", Class: "recClass", Section: "recSection", "Parent Name": "parentFullName", "Parent NIC": "parentNic", "Parent Mobile": "parentPrimaryMobile", "Parent Email": "parentEmail", Building: "building", "Flat Number": "flatNumber", Block: "block", Country: "country", City: "city" };
        Object.entries(map).forEach(([header, key]) => { if (header in row) next[key] = String(row[header]).trim() as never; });
        changes.push(next);
      }
      setStudentImportRows(changes); if (!changes.length) setNotice("No matching Student IDs found in the uploaded file.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to read student CSV."); }
    finally { setStudentImportBusy(false); if (studentImportInputRef.current) studentImportInputRef.current.value = ""; }
  }

  async function applyStudentImport() {
    if (!studentImportRows?.length) return;
    try {
      const incomingSrinRows = new Map<string, string>();
      for (const item of studentImportRows) {
        const imported = item as StudentAdmission;
        const current = students.find((student) => student.id === imported.id);
        const srin = normalizedSrin(imported.srinStatus === "pending" ? "" : imported.registrationNumber);
        if (!current || !srin) continue;
        const duplicateStudent = students.find(
          (student) =>
            student.id !== current.id &&
            normalizedSrin(student.normalizedSrin || student.registrationNumber) === srin,
        );
        if (duplicateStudent) throw new Error(duplicateSrinWarning(duplicateStudent));
        const previousId = incomingSrinRows.get(srin);
        if (previousId && previousId !== current.id)
          throw new Error(`This SIRN is assigned more than once in the uploaded changes (students ${previousId} and ${current.id}).`);
        incomingSrinRows.set(srin, current.id);
      }
      setStudentImportBusy(true);
      for (const item of studentImportRows) {
        const current = students.find((student) => student.id === (item as StudentAdmission).id);
        if (current) await updateStudentAdmission(current.id, item);
      }
      setStudentImportRows(null); setNotice("Student data changes applied successfully.");
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to apply student changes."); }
    finally { setStudentImportBusy(false); }
  }

  async function previewStudentExcel(file?: File) {
    if (!file) return;
    try {
      setStudentExcelBusy(true); setError("");
      const { default: ExcelJS } = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const worksheet = workbook.worksheets[0];
      if (!worksheet) throw new Error("The workbook has no worksheet.");
      const headers = Array.from({ length: worksheet.columnCount }, (_, index) => importText(worksheet.getCell(1, index + 1).text));
      const previews: StudentExcelPreview[] = [];
      const uploadedSrinRows = new Map<string, number>();
      const sourceRows = worksheet.getRows(2, Math.max(0, worksheet.rowCount - 1)) || [];
      sourceRows.forEach((row, index) => {
        const values = Array.from({ length: headers.length }, (_, cellIndex) => importText(row.getCell(cellIndex + 1).text));
        if (!values.some(Boolean)) return;
        const source = Object.fromEntries(headers.map((header, cellIndex) => [header, values[cellIndex] || ""]));
        const rawClass = importValue(source, "ClassID", "Class", "REC Class");
        const fatherName = importValue(source, "FatherName", "Father Name");
        const motherName = importValue(source, "MotherName", "Mother Name");
        const guardianCnic = importValue(source, "GuardianCNIC", "Guardian CNIC", "Parent NIC");
        const rawBform = importValue(source, "B-Form", "Bform");
        const data: AdmissionFormData = {
          ...emptyAdmission(),
          admissionType: "new",
          registrationNumber: importValue(source, "SIRN", "Registration Number"),
          srinPending: !importValue(source, "SIRN", "Registration Number"),
          admissionDate: importDate(importValue(source, "DateOfJoining", "Admission Date", "Date of Joining")),
          firstName: formatPersonName(importValue(source, "FirstName", "First Name")),
          middleName: formatPersonName(importValue(source, "MiddleName", "Middle Name")),
          lastName: formatPersonName(importValue(source, "LastName", "Last Name")),
          gender: importValue(source, "Gender").toLowerCase() === "f" ? "Female" : importValue(source, "Gender").toLowerCase() === "m" ? "Male" : importValue(source, "Gender"),
          dateOfBirth: importDate(importValue(source, "Date of Birth", "DOB")),
          nationality: importValue(source, "Nationality").toLowerCase() === "afg" ? "Afghan" : importValue(source, "Nationality").toLowerCase() === "pak" ? "Pakistani" : importValue(source, "Nationality"),
          familyNumber: importValue(source, "Family Number (BY Council)", "Family Number"),
          familyNumberPending: !importValue(source, "Family Number (BY Council)", "Family Number"),
          bform: rawBform,
          bformPending: !rawBform || rawBform === "-" || rawBform === "--" || importDigits(rawBform).length !== 13,
          recClass: importedClass(rawClass),
          recSection: importValue(source, "Section"),
          parentFullName: formatPersonName(fatherName || motherName),
          parentRelationship: fatherName ? "Father" : motherName ? "Mother" : "Parent/Guardian",
          parentNic: guardianCnic,
          parentNicPending: !guardianCnic,
          parentPrimaryMobile: importValue(source, "MobileNo", "Mobile", "Parent Mobile"),
          building: importValue(source, "Building"),
          flatNumber: importValue(source, "HouseNo", "Flat Number"),
          country: "Pakistan",
          city: "Karachi",
        };
        const warnings = studentWarnings(data);
        const srin = normalizedSrin(data.registrationNumber);
        if (srin) {
          const duplicateStudent = students.find(
            (student) => normalizedSrin(student.normalizedSrin || student.registrationNumber) === srin,
          );
          if (duplicateStudent) warnings.push(duplicateSrinWarning(duplicateStudent));
          const previousRow = uploadedSrinRows.get(srin);
          if (previousRow) warnings.push(`SIRN is duplicated in this upload (also on row ${previousRow}).`);
          else uploadedSrinRows.set(srin, index + 2);
        }
        if (students.some((student) => importDigits(student.bform) === importDigits(data.bform) && importDigits(data.bform).length === 13)) warnings.push("B-Form already exists in student data.");
        previews.push({ rowNumber: index + 2, data, warnings: [...new Set(warnings)] });
      });
      setStudentExcelRows(previews);
      if (!previews.length) setNotice("No student rows were found in the uploaded workbook.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to read the Excel file.");
    } finally {
      setStudentExcelBusy(false);
      if (studentExcelInputRef.current) studentExcelInputRef.current.value = "";
    }
  }

  async function applyStudentExcel() {
    if (!studentExcelRows?.length) return;
    try {
      const duplicateSrinRows = studentExcelRows.filter((row) =>
        row.warnings.some(
          (warning) =>
            warning.includes("This SIRN is already assigned") ||
            warning.includes("SIRN is duplicated in this upload"),
        ),
      );
      if (duplicateSrinRows.length) {
        const duplicateRow = duplicateSrinRows[0];
        const duplicateWarning = duplicateRow.warnings.find(
          (warning) =>
            warning.includes("This SIRN is already assigned") ||
            warning.includes("SIRN is duplicated in this upload"),
        );
        throw new Error(
          `Upload blocked on row ${duplicateRow.rowNumber}: ${duplicateWarning || "Duplicate SIRN detected."}`,
        );
      }
      setStudentExcelBusy(true); setError("");
      for (const item of studentExcelRows) await submitAdmission(item.data);
      setStudentExcelRows(null);
      setNotice("Student data uploaded. Review warning signs before approval.");
      setView("students");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to upload student data.");
    } finally {
      setStudentExcelBusy(false);
    }
  }

  function changeImportedClass(rowNumber: number, recClass: string) {
    setStudentExcelRows((current) => current?.map((row) => {
      if (row.rowNumber !== rowNumber) return row;
      const data = { ...row.data, recClass };
      return { ...row, data, warnings: studentWarnings(data) };
    }) || null);
  }

  function cancelImportedRow(rowNumber: number) {
    setStudentExcelRows((current) => {
      const remaining = current?.filter((row) => row.rowNumber !== rowNumber) || [];
      return remaining.length ? remaining : null;
    });
    if (srinComparisonRow?.rowNumber === rowNumber) setSrinComparisonRow(null);
  }

  function existingStudentForExcelRow(row: StudentExcelPreview) {
    const srin = normalizedSrin(row.data.registrationNumber);
    return srin
      ? students.find(
          (student) => normalizedSrin(student.normalizedSrin || student.registrationNumber) === srin,
        ) || null
      : null;
  }

  function mergeExcelDataIntoExistingStudent(
    existing: StudentAdmission,
    incoming: AdmissionFormData,
  ): AdmissionFormData {
    const importedFields: (keyof AdmissionFormData)[] = [
      "registrationNumber", "admissionDate", "firstName", "middleName", "lastName",
      "gender", "dateOfBirth", "nationality", "familyNumber", "bform", "recClass",
      "recSection", "parentFullName", "parentRelationship", "parentNic",
      "parentPrimaryMobile", "building", "flatNumber", "country", "city",
    ];
    const patch = importedFields.reduce<Partial<AdmissionFormData>>((result, key) => {
      const value = incoming[key];
      if (typeof value === "string" && value.trim()) result[key] = value as never;
      return result;
    }, {});
    return {
      ...existing,
      ...patch,
      srinPending: false,
      bformPending: incoming.bform ? incoming.bformPending : existing.bformPending,
      parentNicPending: incoming.parentNic ? incoming.parentNicPending : existing.parentNicPending,
    };
  }

  async function updateExistingFromExcel(row: StudentExcelPreview) {
    const existing = existingStudentForExcelRow(row);
    if (!existing) {
      setError("The student using this SIRN could not be found. Refresh the page and upload again.");
      return;
    }
    if (!window.confirm(`Update ${existing.firstName} ${existing.lastName} with the uploaded data? Existing photos, documents, approvals, and fields not supplied by the upload will be preserved.`)) return;
    try {
      setStudentExcelBusy(true);
      setError("");
      await updateStudentAdmission(existing.id, mergeExcelDataIntoExistingStudent(existing, row.data));
      setStudentExcelRows((current) => current?.filter((item) => item.rowNumber !== row.rowNumber) || null);
      setSrinComparisonRow(null);
      setNotice(`${existing.firstName} ${existing.lastName} was updated from the uploaded row.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update the existing student.");
    } finally {
      setStudentExcelBusy(false);
    }
  }

  const input = <K extends keyof AdmissionFormData>(key: K) => ({
    value: String(data[key] ?? ""),
    onChange: (
      event: ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => updateField(key, event.target.value as AdmissionFormData[K]),
    className: `input ${errors[key] ? "border-rose-400 ring-2 ring-rose-100" : ""}`,
  });
  const activeProfilePhotoUrl = profilePhotoPreview || data.profilePhotoUrl;
  const activeParentPhotoUrl = parentPhotoPreview || data.parentPhotoUrl;
  const studentAge = calculateAgeOnDate(data.dateOfBirth, todayInPakistan());
  const currentStudents = students.filter((student) => student.status !== "TC");
  const tcStudents = students.filter((student) => student.status === "TC");
  const visibleStudents = view === "tc"
    ? tcStudents
    : currentStudents.filter((student) => {
      const search = studentSearch.trim().toLowerCase();
      const matchesClass = !studentClassFilter || student.recClass === studentClassFilter;
      const matchesNationality = !studentNationalityFilter || (studentNationalityFilter === "__blank_nationality__"
        ? !String(student.nationality || "").trim()
        : student.nationality === studentNationalityFilter);
      const matchesGender = !studentGenderFilter || student.gender === studentGenderFilter;
      const matchesStatus = !studentStatusFilter || student.status === studentStatusFilter;
      const matchesSrin = !studentSrinFilter || (studentSrinFilter === "pending" ? student.srinStatus === "pending" : student.srinStatus !== "pending");
      const matchesSearch = !search || [student.firstName, student.middleName, student.lastName, student.registrationNumber, student.recClass].join(" ").toLowerCase().includes(search);
      return matchesClass && matchesNationality && matchesGender && matchesStatus && matchesSrin && matchesSearch;
    });
  const warningStudent = warningStudentId ? students.find((student) => student.id === warningStudentId) || null : null;
  const warningDetails = warningStudent ? studentWarnings(warningStudent) : [];
  const comparisonExistingStudent = srinComparisonRow ? existingStudentForExcelRow(srinComparisonRow) : null;
  const studentClassOptions = Array.from(new Set([
    ...dataSettings.ageCriteria.map((item) => item.className),
    ...currentStudents.map((student) => student.recClass).filter(Boolean),
  ])).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const studentNationalityOptions = Array.from(new Set([
    ...dataSettings.nationalities,
    ...currentStudents.map((student) => student.nationality).filter((nationality) => nationality.trim()),
  ]));
  const hasBlankNationality = currentStudents.some((student) => !String(student.nationality || "").trim());
  const studentGenderOptions = Array.from(new Set([
    "Female", "Male", "Other",
    ...currentStudents.map((student) => student.gender).filter(Boolean),
  ]));
  const studentStatusOptions = Array.from(new Set([
    "Pending", "Active", "Not Active", "TC",
    ...currentStudents.map((student) => student.status).filter(Boolean),
  ]));
  const comparisonFields: [string, string, string][] = srinComparisonRow && comparisonExistingStudent ? [
    ["SIRN", srinComparisonRow.data.registrationNumber, comparisonExistingStudent.registrationNumber],
    ["Student name", [srinComparisonRow.data.firstName, srinComparisonRow.data.middleName, srinComparisonRow.data.lastName].filter(Boolean).join(" "), [comparisonExistingStudent.firstName, comparisonExistingStudent.middleName, comparisonExistingStudent.lastName].filter(Boolean).join(" ")],
    ["Class", srinComparisonRow.data.recClass, comparisonExistingStudent.recClass],
    ["Admission date", srinComparisonRow.data.admissionDate, comparisonExistingStudent.admissionDate],
    ["Date of birth", srinComparisonRow.data.dateOfBirth, comparisonExistingStudent.dateOfBirth],
    ["Gender", srinComparisonRow.data.gender, comparisonExistingStudent.gender],
    ["Nationality", srinComparisonRow.data.nationality, comparisonExistingStudent.nationality],
    ["B-Form", srinComparisonRow.data.bform, comparisonExistingStudent.bform],
    ["Parent / guardian", srinComparisonRow.data.parentFullName, comparisonExistingStudent.parentFullName],
    ["Parent mobile", srinComparisonRow.data.parentPrimaryMobile, comparisonExistingStudent.parentPrimaryMobile],
    ["Address", [srinComparisonRow.data.building, srinComparisonRow.data.flatNumber, srinComparisonRow.data.city].filter(Boolean).join(", "), [comparisonExistingStudent.building, comparisonExistingStudent.flatNumber, comparisonExistingStudent.city].filter(Boolean).join(", ")],
  ] : [];
  const warningBlocking = warningDetails.filter((warning) => !isLowLevelWarning(warning));
  const warningLowLevel = warningDetails.filter(isLowLevelWarning);
  const parentClassOptions = Array.from(new Set(students.map((student) => student.recClass).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  const parentSectionOptions = ["ECD", "LPS", "UPS", "STEP", "HRE"];
  const parentSectionCounts = Object.fromEntries(parentSectionOptions.map((section) => [
    section,
    parents.filter((parent) => students.some((student) => hasLinkedParent(student, parent.id) && parentSectionGroup(student) === section)).length,
  ]));
  const filteredParents = parents
    .filter((parent) => {
      const linkedStudents = students.filter((student) => hasLinkedParent(student, parent.id));
      const matchesSearch = [parent.fullName, parent.nic, parent.primaryMobile]
        .join(" ")
        .toLowerCase()
        .includes(parentSearch.trim().toLowerCase());
      const matchesClass = !parentClassFilter || linkedStudents.some((student) => student.recClass === parentClassFilter);
      const matchesSection = !parentSectionFilter || linkedStudents.some((student) => parentSectionGroup(student) === parentSectionFilter);
      return matchesSearch && matchesClass && matchesSection;
    })
    .slice()
    .sort((a, b) => {
      if (parentSort === "class") {
        const classA = students.filter((student) => hasLinkedParent(student, a.id)).map((student) => student.recClass).filter(Boolean).sort()[0] || "";
        const classB = students.filter((student) => hasLinkedParent(student, b.id)).map((student) => student.recClass).filter(Boolean).sort()[0] || "";
        return classA.localeCompare(classB) || a.fullName.localeCompare(b.fullName);
      }
      return a.fullName.localeCompare(b.fullName);
    });

  return (
    <div className="admission-mobile-text space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 sm:grid-cols-5">
        {[
          { value: "form", label: "New Admission", Icon: Plus, count: "" },
          {
            value: "drafts",
            label: "Drafts",
            Icon: Clock3,
            count: drafts.length ? String(drafts.length) : "",
          },
          {
            value: "students",
            label: "Students",
            Icon: Users,
            count: currentStudents.length ? String(currentStudents.length) : "",
          },
          {
            value: "parents",
            label: "Parents",
            Icon: UserRound,
            count: parents.length ? String(parents.length) : "",
          },
          {
            value: "tc",
            label: "TC Students",
            Icon: FileText,
            count: tcStudents.length ? String(tcStudents.length) : "",
          },
        ].map(({ value, label, Icon, count }) => (
          <button
            key={String(value)}
            type="button"
            onClick={() => setView(value as typeof view)}
            className={`inline-flex min-h-10 min-w-0 items-center justify-center gap-2 rounded-lg border px-2 text-xs font-semibold transition sm:px-3 ${
              view === value
                ? "border-primary bg-primary text-white shadow-sm"
                : "border-slate-200 text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Icon size={15} className="shrink-0" />
            <span className="truncate">{label}</span>
            {count && (
              <span className="rounded-full bg-white/20 px-1.5 py-0.5">
                {count}
              </span>
            )}
          </button>
        ))}
      </div>

      {!permissionLoading && !canWrite && (
        <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700">
          Read Only access: you can view admissions, but cannot create, edit,
          submit, or delete them.
        </p>
      )}
      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            <X size={16} />
          </button>
        </div>
      )}
      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-700">
          <span className="flex items-center gap-2">
            <CheckCircle2 size={16} />
            {notice}
          </span>
          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {view === "drafts" && (
        <section className="card overflow-hidden">
          <header className="border-b p-4">
            <h2 className="font-bold">Admission Drafts</h2>
            <p className="text-xs text-slate-500">
              Resume incomplete admissions without losing entered information.
            </p>
          </header>
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-400">
              Loading drafts...
            </p>
          ) : drafts.length ? (
            <div className="divide-y">
              {drafts.map((draft) => (
                <article
                  key={draft.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold">
                        {[draft.data.firstName, draft.data.lastName]
                          .filter(Boolean)
                          .join(" ") || "Unnamed student"}
                      </h3>
                      <Badge tone="amber">Draft</Badge>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Updated{" "}
                      {new Date(draft.updatedAt).toLocaleString("en-PK")}
                    </p>
                  </div>
                  {canWrite && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => resumeDraft(draft)}
                        className="btn-primary"
                      >
                        Resume
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const studentName = [draft.data.firstName, draft.data.lastName]
                            .filter(Boolean)
                            .join(" ") || "this admission";
                          const confirmation = window.prompt(
                            `Delete ${studentName} draft? This will also remove its stored images and cannot be undone.\n\nType DELETE to confirm.`,
                          );
                          if (confirmation === "DELETE") {
                            void deleteAdmissionDraft(draft.id);
                          } else if (confirmation !== null) {
                            setError("Draft was not deleted. Type DELETE exactly to confirm.");
                          }
                        }}
                        className="btn-secondary text-rose-600"
                      >
                        <Trash2 size={15} />
                        Delete
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <Empty text="No admission drafts." />
          )}
        </section>
      )}

      {view === "parents" && (
        <section className="card overflow-hidden">
          <header className="border-b p-4">
            <h2 className="font-bold">All Parents / Guardians</h2>
            <p className="text-xs text-slate-500">
              Saved family contacts and their linked students.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px_160px_140px]">
              <label className="relative block">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  value={parentSearch}
                  onChange={(event) => setParentSearch(event.target.value)}
                  className="input !pl-9"
                  placeholder="Search by name, CNIC or mobile..."
                  aria-label="Search parents"
                />
              </label>
              <select value={parentClassFilter} onChange={(event) => setParentClassFilter(event.target.value)} className="input" aria-label="Filter parents by class">
                <option value="">All classes</option>
                {parentClassOptions.map((className) => <option key={className} value={className}>{className}</option>)}
              </select>
              <select value={parentSectionFilter} onChange={(event) => setParentSectionFilter(event.target.value)} className="input" aria-label="Filter parents by section">
                <option value="">All sections</option>
                {parentSectionOptions.map((section) => <option key={section} value={section}>{section} ({parentSectionCounts[section] || 0} parents)</option>)}
              </select>
              <select value={parentSort} onChange={(event) => setParentSort(event.target.value as typeof parentSort)} className="input" aria-label="Sort parents">
                <option value="name">Sort: Name</option>
                <option value="class">Sort: Class</option>
              </select>
            </div>
            <p className="mt-2 text-xs font-semibold text-slate-500">
              Showing {filteredParents.length} of {parents.length} parents
            </p>
          </header>
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-400">Loading parents...</p>
          ) : filteredParents.length ? (
            <div className="divide-y">
              {filteredParents.map((parent) => {
                  const linkedStudents = students.filter((student) => hasLinkedParent(student, parent.id));
                  const linkedCount = linkedStudents.length;
                  const linkedClasses = Array.from(new Set(linkedStudents.map((student) => student.recClass).filter(Boolean))).join(", ");
                  const linkedSections = Array.from(new Set(linkedStudents.map(parentSectionGroup).filter(Boolean))).join(", ");
                  return (
                    <article key={parent.id} className="flex w-full flex-wrap items-center gap-3 p-4 hover:bg-slate-50 sm:flex-nowrap">
                      <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
                        {parent.photoUrl ? (
                          <SecureImage src={getDriveImageUrl(parent.photoUrl)} alt="" className="h-full w-full object-cover" />
                        ) : (
                          parent.fullName.split(" ").map((part) => part[0]).slice(0, 2).join("")
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold">{parent.fullName}</span>
                        <span className="block truncate text-xs text-slate-500">
                          {parent.relationship} · {formatNic(parent.nic)}
                        </span>
                        {(linkedClasses || linkedSections) && <span className="mt-1 block truncate text-xs text-blue-700">
                          {linkedClasses ? `Class: ${linkedClasses}` : ""}{linkedSections ? ` · Section: ${linkedSections}` : ""}
                        </span>}
                      </span>
                      <Badge tone={linkedCount ? "green" : "slate"}>
                        {linkedCount} {linkedCount === 1 ? "Student" : "Students"}
                      </Badge>
                      <button
                        type="button"
                        onClick={() => setSelectedParent(parent)}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:border-primary hover:bg-blue-50 hover:text-primary"
                        aria-label={`View ${parent.fullName}`}
                        title="View parent information"
                      >
                        <Eye size={17} />
                      </button>
                    </article>
                  );
                })}
            </div>
          ) : (
            <Empty
              text={
                parentSearch.trim() || parentClassFilter || parentSectionFilter
                  ? "No parents match this search."
                  : "No parents or guardians found."
              }
            />
          )}
        </section>
      )}

      {(view === "students" || view === "tc") && (
        <section className="card overflow-hidden">
          <header className="border-b p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h2 className="font-bold">{view === "tc" ? "TC Students" : "Admitted Students"}</h2>
            <p className="text-xs text-slate-500">
              {view === "tc"
                ? "Students moved to TC. Parent and admission history is retained."
                : "Student profiles, activity status, and SIRN status."}
            </p></div>
              {view === "students" && <div className="flex flex-wrap gap-2"><button type="button" onClick={downloadStudentData} disabled={!students.length} className="btn-secondary disabled:opacity-50"><Download size={16}/> Download Student Data</button>{canWrite && <><button type="button" onClick={() => studentExcelInputRef.current?.click()} disabled={studentExcelBusy} className="btn-primary disabled:opacity-50"><FileSpreadsheet size={16}/> {studentExcelBusy ? "Reading Excel..." : "Upload Excel Students"}</button><input ref={studentExcelInputRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={(event) => void previewStudentExcel(event.target.files?.[0])}/><button type="button" onClick={() => studentImportInputRef.current?.click()} disabled={studentImportBusy} className="btn-secondary disabled:opacity-50"><Upload size={16}/> {studentImportBusy ? "Checking..." : "Update CSV"}</button><input ref={studentImportInputRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(event) => void previewStudentImport(event.target.files?.[0])}/></>}</div>}
            </div>
            {view === "students" && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <label htmlFor="student-search" className="sr-only">Search students</label>
                <input id="student-search" className="input min-w-48 max-w-xs py-2 text-sm" placeholder="Search name or SIRN" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} />
                <select id="student-class-filter" aria-label="Filter by class" className="input max-w-40 py-2 text-sm" value={studentClassFilter} onChange={(event) => setStudentClassFilter(event.target.value)}>
                  <option value="">All Classes</option>
                  {studentClassOptions.map((className) => <option key={className} value={className}>{className}</option>)}
                </select>
                <button type="button" onClick={() => setShowStudentFilters((current) => !current)} className="btn-secondary py-2 text-sm">
                  {showStudentFilters ? "Hide filters" : "More filters"}
                </button>
                {showStudentFilters && (
                  <>
                    <select id="student-nationality-filter" aria-label="Filter by nationality" className="input max-w-40 py-2 text-sm" value={studentNationalityFilter} onChange={(event) => setStudentNationalityFilter(event.target.value)}>
                      <option value="">All Nationalities</option>
                      {studentNationalityOptions.map((nationality) => <option key={nationality} value={nationality}>{nationality}</option>)}
                      {hasBlankNationality && <option value="__blank_nationality__">Blank</option>}
                    </select>
                    <select id="student-gender-filter" aria-label="Filter by gender" className="input max-w-32 py-2 text-sm" value={studentGenderFilter} onChange={(event) => setStudentGenderFilter(event.target.value)}>
                      <option value="">All Genders</option>{studentGenderOptions.map((gender) => <option key={gender} value={gender}>{gender}</option>)}
                    </select>
                    <select id="student-status-filter" aria-label="Filter by status" className="input max-w-36 py-2 text-sm" value={studentStatusFilter} onChange={(event) => setStudentStatusFilter(event.target.value)}>
                      <option value="">All Statuses</option>{studentStatusOptions.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                    <select id="student-srin-filter" aria-label="Filter by SIRN status" className="input max-w-32 py-2 text-sm" value={studentSrinFilter} onChange={(event) => setStudentSrinFilter(event.target.value)}>
                      <option value="">All SIRN</option><option value="assigned">Assigned</option><option value="pending">Pending</option>
                    </select>
                  </>
                )}
                <span className="text-xs text-slate-500">{studentSearch.trim() ? visibleStudents.length + " matching student" + (visibleStudents.length === 1 ? "" : "s") : visibleStudents.length + " student" + (visibleStudents.length === 1 ? "" : "s")}</span>
              </div>
            )}
          </header>
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-400">
              Loading students...
            </p>
          ) : visibleStudents.length ? (
            <div className="divide-y">
              {visibleStudents.map((student) => {
                const warnings = studentWarnings(student);
                const blockingWarnings = warnings.filter((warning) => !isLowLevelWarning(warning));
                const lowLevelWarnings = warnings.filter(isLowLevelWarning);
                const primaryRelationship = student.parentRelationship?.trim().toLowerCase();
                const secondaryRelationship = student.secondaryParentRelationship?.trim().toLowerCase();
                const fatherName = primaryRelationship === "father"
                  ? student.parentFullName
                  : secondaryRelationship === "father"
                    ? student.secondaryParentFullName
                    : "";
                const displayName = [student.firstName, fatherName, student.lastName]
                  .map((part) => part?.trim())
                  .filter(Boolean)
                  .join(" ");
                return <div key={student.id}>
                <article
                  className={view === "tc"
                    ? "grid w-full grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-2 p-3 hover:bg-slate-50 sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:p-4"
                    : "flex w-full flex-wrap items-center gap-2 p-3 hover:bg-slate-50 sm:gap-3 sm:p-4 sm:flex-nowrap"}
                >
                  <StudentPhoto name={displayName} photoUrl={student.profilePhotoUrl ? getDriveImageUrl(student.profilePhotoUrl) : undefined} sizeClassName="h-10 w-10" className={`bg-blue-100 text-xs ${view === "tc" ? "col-start-1 row-start-1" : ""}`} />
                  <span className={`min-w-0 flex-1 ${view === "tc" ? "col-start-2 row-start-1" : ""}`}>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="min-w-0 whitespace-normal break-words text-sm font-bold leading-tight sm:truncate">
                        {displayName}
                      </span>
                      {whatsappUrl(student.parentPrimaryMobile) && (
                        <>
                          <a
                            href={whatsappUrl(student.parentPrimaryMobile)}
                            target="_blank"
                            rel="noreferrer"
                            className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-50 hover:bg-emerald-100"
                            aria-label={`WhatsApp parent of ${student.firstName} ${student.lastName}`}
                            title={`WhatsApp parent: ${student.parentPrimaryMobile}`}
                          >
                            <WhatsAppIcon size={15} />
                          </a>
                          <a
                            href={`tel:${student.parentPrimaryMobile}`}
                            className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-blue-50 text-blue-600 hover:bg-blue-100"
                            aria-label={`Call parent of ${student.firstName} ${student.lastName}`}
                            title={`Call parent: ${student.parentPrimaryMobile}`}
                          >
                            <Phone size={13} />
                          </a>
                        </>
                      )}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {student.recClass}
                      <span className="sm:hidden">
                        {student.srinStatus === "pending"
                          ? " · SIRN Pending"
                          : ` · ${student.registrationNumber}`}
                      </span>
                      <span className="ml-1 hidden align-middle sm:inline-flex">
                        <Badge
                          tone={
                            student.srinStatus === "pending" ? "amber" : "green"
                          }
                        >
                          {student.srinStatus === "pending"
                            ? "SIRN Pending"
                            : student.registrationNumber}
                        </Badge>
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-400">{formatAdmissionDate(student.admissionDate)}</span>
                  </span>
                  {view === "tc" && (
                    <span className="col-start-2 row-start-2 grid min-w-0 gap-x-4 gap-y-1 rounded-lg border border-blue-100 bg-blue-50/60 p-2 text-xs sm:col-end-[-1] sm:w-full sm:justify-self-stretch sm:grid-cols-3 sm:p-2.5">
                      <span className="font-bold uppercase tracking-wide text-blue-700 sm:col-span-3">Issued TC Information</span>
                      <span className="min-w-0 break-words text-slate-600">
                        <span className="font-semibold text-slate-500">TC Number: </span>
                        {student.issuedTcNumber || "—"}
                      </span>
                      <span className="min-w-0 break-words text-slate-600">
                        <span className="font-semibold text-slate-500">Going to REC: </span>
                        {student.tcDestinationRec || "—"}
                      </span>
                      <span className="min-w-0 break-words text-slate-600 sm:col-span-3">
                        <span className="font-semibold text-slate-500">Reason: </span>
                        {student.tcIssueReason || "—"}
                      </span>
                    </span>
                  )}
                  {view !== "tc" && (warnings.length > 0 || student.status === "Pending") && <span className="basis-full sm:hidden" aria-hidden="true" />}
                  <div className={`flex w-full items-center gap-2 ${view === "tc" ? "col-start-2 row-start-3 sm:col-start-3 sm:row-start-1 sm:w-auto" : "sm:contents"}`}>
                  {warnings.length > 0 && <button type="button" onClick={() => setWarningStudentId((current) => current === student.id ? "" : student.id)} className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${blockingWarnings.length ? "bg-rose-100 text-rose-700 hover:bg-rose-200" : "bg-amber-50 text-amber-700 hover:bg-amber-100"}`} aria-expanded={warningStudentId === student.id} aria-label={`Show warnings for ${student.firstName} ${student.lastName}: ${blockingWarnings.length} required, ${lowLevelWarnings.length} image`} title={`${blockingWarnings.length} required · ${lowLevelWarnings.length} image warnings. Show details`}><AlertTriangle size={15} /></button>}
                  {student.status === "TC" ? (
                    <Badge tone="blue">TC</Badge>
                  ) : student.status === "Pending" ? (
                    canApproveAdmissions ? (
                      blockingWarnings.length > 0 ? (
                        <span className="hidden rounded-full border border-amber-100 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 sm:inline-flex">Fix warnings before approval</span>
                      ) : <button
                        type="button"
                        onClick={() => {
                          setError("");
                          setApprovalRemarks("");
                          setApprovingStudent(student);
                        }}
                        className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-amber-100 px-2 text-xs font-bold text-amber-800 hover:bg-amber-200 sm:px-3"
                        title="Approve admission"
                      >
                        <Check size={14} />
                        <span className="hidden sm:inline">Approve</span>
                      </button>
                    ) : (
                      <Badge tone="amber">Pending</Badge>
                    )
                  ) : canWrite ? (
                    <button
                      type="button"
                      onClick={() => void toggleStudentStatus(student)}
                      disabled={studentActionId === student.id}
                      className={`shrink-0 rounded-full px-2 py-1.5 text-xs font-bold disabled:opacity-50 sm:px-3 ${student.status === "Active" ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}
                      title={`Mark as ${student.status === "Active" ? "Not Active" : "Active"}`}
                    >
                      <span className="hidden sm:inline">{student.status}</span>
                      <span className="sm:hidden">
                        {student.status === "Active" ? "A" : "N/A"}
                      </span>
                    </button>
                  ) : (
                    <Badge tone={student.status === "Active" ? "green" : "slate"}>
                      {student.status}
                    </Badge>
                  )}
                  <div className="ml-auto flex shrink-0 flex-nowrap justify-end gap-1.5 sm:ml-0 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedStudent(student)}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:border-primary hover:bg-blue-50 hover:text-primary sm:h-9 sm:w-9"
                    aria-label={`View ${student.firstName} ${student.lastName}`}
                    title="View full student information"
                  >
                    <Eye size={17} />
                  </button>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() => editStudent(student)}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:border-primary hover:bg-blue-50 hover:text-primary sm:h-9 sm:w-9"
                      aria-label={`Edit ${student.firstName} ${student.lastName}`}
                      title="Edit student information"
                    >
                      <Pencil size={16} />
                    </button>
                  )}
                  {person?.lead && student.status !== "TC" && (
                    <button
                      type="button"
                      onClick={() => void moveToTc(student)}
                      disabled={studentActionId === student.id}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50 disabled:opacity-50 sm:h-9 sm:w-9"
                      aria-label={`Move ${student.firstName} ${student.lastName} to TC`}
                      title="Move to TC Students"
                    >
                      <FileText size={16} />
                    </button>
                  )}
                  {person?.lead && student.status === "TC" && (
                    <>
                      <button
                        type="button"
                        onClick={() => editTcInformation(student)}
                        disabled={studentActionId === student.id}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-600 hover:border-primary hover:bg-blue-50 hover:text-primary disabled:opacity-50"
                        aria-label={`Edit TC information for ${student.firstName} ${student.lastName}`}
                        title="Edit issued TC information"
                      >
                        <FilePenLine size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestRestoreTcStudent(student)}
                        disabled={studentActionId === student.id}
                        className="shrink-0 rounded-lg border border-emerald-200 px-2 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                        title="Restore as Active"
                      >
                        Restore
                      </button>
                      <button
                        type="button"
                        onClick={() => void permanentlyDeleteTcStudent(student)}
                        disabled={studentActionId === student.id}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                        aria-label={`Permanently delete ${student.firstName} ${student.lastName}`}
                        title="Permanently delete TC student"
                      >
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                  </div>
                  </div>
                </article>
                {warningStudentId === student.id && <div className="hidden">
                  {blockingWarnings.length > 0 && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-900"><p className="mb-2 font-bold text-rose-700">Required information — fix before approval</p><ul className="grid gap-1 sm:grid-cols-2">{blockingWarnings.map((warning) => <li key={warning} className="flex items-start gap-1.5"><AlertTriangle size={13} className="mt-0.5 shrink-0 text-rose-600" />{warning}</li>)}</ul></div>}
                  {lowLevelWarnings.length > 0 && <div className="rounded-lg border border-amber-100 bg-amber-50/60 p-3 text-amber-900"><p className="mb-2 font-bold text-amber-700">Low-level warnings — approval is allowed</p><ul className="grid gap-1 sm:grid-cols-2">{lowLevelWarnings.map((warning) => <li key={warning} className="flex items-start gap-1.5"><AlertTriangle size={13} className="mt-0.5 shrink-0 text-amber-500" />{warning}</li>)}</ul></div>}
                </div>}
                </div>;
              })}
            </div>
          ) : (
            <Empty text={view === "tc" ? "No TC students." : "No admitted students yet."} />
          )}
        </section>
      )}

      {warningStudent && <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4" onMouseDown={() => setWarningStudentId("")}>
        <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-4 shadow-2xl sm:p-5" onMouseDown={(event) => event.stopPropagation()}>
          <div className="mb-4 flex items-start justify-between gap-3"><div><h3 className="font-bold text-slate-950">Warnings for {warningStudent.firstName} {warningStudent.lastName}</h3><p className="mt-1 text-xs text-slate-500">Review the information below before approval.</p></div><button type="button" onClick={() => setWarningStudentId("")} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close warnings"><X size={18} /></button></div>
          <div className="space-y-3 text-xs">
            {warningBlocking.length > 0 && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-900"><p className="mb-2 font-bold text-rose-700">Required information — fix before approval</p><ul className="grid gap-1 sm:grid-cols-2">{warningBlocking.map((warning) => <li key={warning} className="flex items-start gap-1.5"><AlertTriangle size={13} className="mt-0.5 shrink-0 text-rose-600" />{warning}</li>)}</ul></div>}
            {warningLowLevel.length > 0 && <div className="rounded-lg border border-amber-100 bg-amber-50/60 p-3 text-amber-900"><p className="mb-2 font-bold text-amber-700">Low-level warnings — approval is allowed</p><ul className="grid gap-1 sm:grid-cols-2">{warningLowLevel.map((warning) => <li key={warning} className="flex items-start gap-1.5"><AlertTriangle size={13} className="mt-0.5 shrink-0 text-amber-500" />{warning}</li>)}</ul></div>}
          </div>
        </div>
      </div>}

      {view === "form" && canWrite && (
        <div className="space-y-4">
          <section className="card overflow-hidden">
            <header className="border-b bg-gradient-to-r from-blue-50 to-white px-4 py-4 sm:px-5">
              <h2 className="text-lg font-bold text-slate-950">
                {editingStudentId
                  ? "Edit Student Information"
                  : draftId
                    ? "Resume Student Admission"
                    : "New Student Admission"}
              </h2>
              <p className="text-xs text-slate-500">
                {editingStudentId
                  ? "Update the student details and save the existing record."
                  : "Follow the steps below to add a new student to REC."}
              </p>
            </header>
            <div className="px-3 py-4 sm:px-5">
              <div className="relative flex items-start justify-between">
                <div className="absolute left-[8%] right-[8%] top-3 h-px bg-slate-200" />
                {steps.map((label, index) => {
                  const number = index + 1;
                  const active = number === step;
                  const complete = number < step;
                  return (
                    <button
                      type="button"
                      key={label}
                      onClick={() => number < step && setStep(number)}
                      className="relative z-10 flex flex-1 flex-col items-center gap-1 text-center"
                    >
                      <span
                        className={`grid h-6 w-6 place-items-center rounded-full text-[10px] font-bold ${active ? "bg-primary text-white ring-4 ring-blue-100" : complete ? "bg-emerald-500 text-white" : "border border-slate-200 bg-slate-100 text-slate-500"}`}
                      >
                        {complete ? <Check size={13} /> : number}
                      </span>
                      <span
                        className={`hidden text-[10px] font-semibold sm:block ${active ? "text-primary" : "text-slate-500"}`}
                      >
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex justify-between text-xs font-semibold sm:hidden">
                <span className="text-primary">{steps[step - 1]}</span>
                <span className="text-slate-400">
                  {step} of {steps.length}
                </span>
              </div>
            </div>
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
            <section className="card p-4 sm:p-5">
              {step === 1 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="section-title">Admission Setup</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Select the admission route and connect a parent record.
                    </p>
                  </div>
                  <div>
                    <p className="label">
                      Admission Type <span className="text-rose-500">*</span>
                    </p>
                    <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                      {(["new", "transfer", "other"] as AdmissionType[]).map(
                        (type) => (
                          <button
                            type="button"
                            key={type}
                            onClick={() => changeAdmissionType(type)}
                            className={`min-w-0 rounded-xl border px-1.5 py-2 text-center transition sm:p-3 sm:text-left ${data.admissionType === type ? "border-primary bg-blue-50 ring-1 ring-primary" : "border-slate-200 hover:border-blue-200"}`}
                          >
                            <span className="flex min-w-0 flex-col items-center gap-1 text-[10px] font-bold leading-tight sm:flex-row sm:gap-2 sm:text-xs">
                              <span
                                className={`h-3 w-3 shrink-0 rounded-full border ${data.admissionType === type ? "border-4 border-primary" : "border-slate-300"}`}
                              />
                              <span className="sm:hidden">
                                {type === "new"
                                  ? "New"
                                  : type === "transfer"
                                    ? "Transfer with TC"
                                    : "Without TC"}
                              </span>
                              <span className="hidden sm:inline">
                                {admissionTypeLabel(type)}
                              </span>
                            </span>
                            <span className="mt-1 hidden pl-5 text-[10px] leading-4 text-slate-500 sm:block">
                              {type === "new"
                                ? "Student joining REC for the first time"
                                : type === "transfer"
                                  ? "Student transferring with a certificate"
                                  : "Admission without a transfer certificate"}
                            </span>
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                  <div>
                    <Field
                      label="Existing Parent / Guardian CNIC (optional)"
                      required={false}
                      error={errors.parentNic}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          value={formatNic(data.parentNic)}
                          onChange={(event) => {
                            setParentLookup(null);
                            setParentMessage("");
        setShowSecondParent(true);
                            updateField(
                              "parentNic",
                              formatNic(event.target.value),
                            );
                            updateField("parentId", "");
                          }}
                          inputMode="numeric"
                          maxLength={15}
                          disabled={data.parentNicPending}
                          className={`input ${errors.parentNic ? "border-rose-400 ring-2 ring-rose-100" : ""}`}
                          placeholder="42101-1234567-1"
                        />
                        <button
                          type="button"
                          onClick={() => void checkParent()}
                          disabled={busy || data.parentNicPending}
                          className="btn-primary shrink-0"
                        >
                          <Search size={15} />
                          {busy ? "Checking..." : "Check Parent"}
                        </button>
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={data.parentNicPending}
                          onClick={() => {
                            setParentLookup(null);
                            setParentMessage("");
    setShowSecondParent(true);
                            setData((current) => ({
                              ...current,
                              parentNicPending: !current.parentNicPending,
                              parentNic: !current.parentNicPending ? "" : current.parentNic,
                              parentId: "",
                            }));
                            setErrors((current) => {
                              const next = { ...current };
                              delete next.parentNic;
                              return next;
                            });
                          }}
                          className={`relative h-6 w-11 rounded-full transition ${data.parentNicPending ? "bg-primary" : "bg-slate-300"}`}
                        >
                          <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${data.parentNicPending ? "left-6" : "left-1"}`} />
                        </button>
                        <span className="text-xs font-semibold text-slate-600">Guardian NIC not available yet</span>
                        {data.parentNicPending && <Badge tone="amber">NIC Pending</Badge>}
                      </div>
                    </Field>
                  </div>
                  {parentLookup && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-200 text-sm font-bold text-emerald-800">
                            {parentLookup.photoUrl ? (
                              <SecureImage src={getDriveImageUrl(parentLookup.photoUrl)} alt="" className="h-full w-full object-cover" />
                            ) : (
                              parentLookup.fullName
                                .split(" ")
                                .map((part) => part[0])
                                .slice(0, 2)
                                .join("")
                            )}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="text-sm font-bold">
                                {parentLookup.fullName}
                              </h4>
                              <Badge tone="green">Existing parent found</Badge>
                            </div>
                            <p className="mt-1 text-xs text-slate-600">
                              {parentLookup.relationship} ·{" "}
                              {formatNic(parentLookup.nic)}
                            </p>
                            <p className="text-xs text-slate-600">
                              <a href={whatsappUrl(parentLookup.primaryMobile)} target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 hover:underline">
                                {parentLookup.primaryMobile} (WhatsApp)
                              </a>{" "}·{" "}
                              {[
                                parentLookup.building,
                                parentLookup.flatNumber,
                                parentLookup.city,
                                parentLookup.country,
                              ]
                                .filter(Boolean)
                                .join(", ")}
                            </p>
                            <p className="text-xs text-slate-600">
                              Emergency: {parentLookup.emergencyName} ·{" "}
                              {parentLookup.emergencyNumber}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-2">
                          <button
                            type="button"
                            onClick={() => selectParent(parentLookup)}
                            disabled={data.parentId === parentLookup.id}
                            className="btn-primary"
                          >
                            <Check size={15} />
                            {data.parentId === parentLookup.id ? "Added" : "Yes, Use Parent"}
                          </button>
                          <button
                            type="button"
                            onClick={rejectParentMatch}
                            className="btn-secondary"
                          >
                            No
                          </button>
                        </div>
                      </div>
                      {showSecondParent && data.secondaryParentFullName && (
                        <div className="mt-3 rounded-lg border border-emerald-200 bg-white/70 p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-emerald-900">
                              {data.secondaryParentFullName}
                            </span>
                            <Badge tone="green">Second parent linked</Badge>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            {data.secondaryParentRelationship} · {formatNic(data.secondaryParentNic)}
                          </p>
                          <p className="text-xs text-slate-600">
                            {data.secondaryParentPrimaryMobile} (WhatsApp)
                          </p>
                        </div>
                      )}
                      {linkedStudents.length > 0 && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <span className="text-xs text-slate-500">
                            Family members:
                          </span>
                          {linkedStudents.map((student) => (
                            <button
                              type="button"
                              key={student.id}
                              onClick={() => setSelectedStudent(student)}
                              className="chip cursor-pointer hover:border-primary hover:bg-blue-50 hover:text-primary"
                              title="View family member"
                            >
                              <Eye size={12} />
                              {student.firstName} {student.lastName} · {student.recClass} · {student.srinStatus === "pending" ? "SIRN Pending" : `SIRN ${student.registrationNumber}`}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {parentMessage && !parentLookup && (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                      <span>{parentMessage}</span>
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="btn-secondary"
                      >
                        Add New Parent/Guardian
                      </button>
                    </div>
                  )}
                  <div className="grid gap-4 border-t pt-5 sm:grid-cols-2">
                    <Field
                      label="Registration Number / SIRN"
                      required={!data.srinPending}
                      error={errors.registrationNumber}
                    >
                      <input
                        {...input("registrationNumber")}
                        disabled={data.srinPending}
                        placeholder="Enter manually"
                      />
                    </Field>
                    <Field
                      label="Admission Date"
                      required
                      error={errors.admissionDate}
                    >
                      <input {...input("admissionDate")} type="date" />
                    </Field>
                    <label className="flex items-center gap-3 sm:col-span-2">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={data.srinPending}
                        onClick={() =>
                          setData((current) => ({
                            ...current,
                            srinPending: !current.srinPending,
                            registrationNumber: "",
                          }))
                        }
                        className={`relative h-6 w-11 rounded-full transition ${data.srinPending ? "bg-primary" : "bg-slate-300"}`}
                      >
                        <span
                          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${data.srinPending ? "left-6" : "left-1"}`}
                        />
                      </button>
                      <span className="text-xs font-semibold text-slate-600">
                        SIRN not assigned yet
                      </span>
                      {data.srinPending && (
                        <Badge tone="amber">SIRN Pending</Badge>
                      )}
                    </label>
                  </div>
                  {data.admissionType === "transfer" && (
                    <div className="grid gap-4 rounded-xl border bg-slate-50 p-4 sm:grid-cols-2">
                      <Field
                        label="Previous REC Name"
                        required
                        error={errors.previousRecName}
                      >
                        <input {...input("previousRecName")} />
                      </Field>
                      <Field label="Previous City">
                        <input {...input("previousCity")} />
                      </Field>
                      <Field label="TC Number" required error={errors.tcNumber}>
                        <input {...input("tcNumber")} />
                      </Field>
                      <Field label="Date of Leaving">
                        <input {...input("leavingDate")} type="date" />
                      </Field>
                      <Field
                        label="Reason for Transfer"
                        required
                        error={errors.transferReason}
                        wide
                      >
                        <textarea {...input("transferReason")} rows={3} />
                      </Field>
                    </div>
                  )}
                  {data.admissionType === "other" && (
                    <div className="grid gap-4 rounded-xl border bg-slate-50 p-4 sm:grid-cols-2">
                      <Field label="Previous REC Name">
                        <input {...input("previousRecName")} />
                      </Field>
                      <Field
                        label="Reason for Admission Without TC"
                        required
                        error={errors.withoutTcReason}
                      >
                        <textarea {...input("withoutTcReason")} rows={3} />
                      </Field>
                    </div>
                  )}
                  <div className="border-t pt-5">
                    <h4 className="mb-3 text-sm font-bold">REC Education</h4>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label="Religious Education Centre" required error={errors.recName}>
                        <input {...input("recName")} />
                      </Field>
                      <Field label="Student Date of Birth" required error={errors.dateOfBirth}>
                        <input
                          value={data.dateOfBirth}
                          onChange={(event) => updateDateOfBirth(event.target.value)}
                          type="date"
                          className={`input ${errors.dateOfBirth ? "border-rose-400 ring-2 ring-rose-100" : ""}`}
                        />
                      </Field>
                      <Field label="REC Class" required error={errors.recClass}>
                        <select {...input("recClass")}>
                          <option value="">Select class</option>
                          {data.recClass && !dataSettings.ageCriteria.some((item) => item.className === data.recClass) && <option>{data.recClass}</option>}
                          {dataSettings.ageCriteria.map((criterion) => (
                            <option key={criterion.className} value={criterion.className}>
                              {criterion.className} (age {criterion.age})
                            </option>
                          ))}
                        </select>
                        <span className="mt-1 block text-[10px] text-slate-400">
                          Suggested automatically from the student&apos;s DOB; you can change it manually.
                        </span>
                      </Field>
                      <Field label="Age (Automatic)">
                        <input value={studentAge} readOnly placeholder="Calculated from DOB" className="input bg-slate-50" />
                      </Field>
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="section-title">Student Details</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Enter the student&apos;s identity and medical information.
                    </p>
                  </div>
                  <div className="flex flex-col gap-4 rounded-xl border bg-slate-50 p-4 sm:flex-row sm:items-center">
                    {activeProfilePhotoUrl ? (
                      <SecureImage
                        src={getDriveImageUrl(activeProfilePhotoUrl)}
                        alt="Student preview"
                        className="h-24 w-24 rounded-full border bg-white object-cover"
                      />
                    ) : (
                      <span className="grid h-24 w-24 place-items-center rounded-full bg-blue-100 text-primary">
                        <UserRound size={34} />
                      </span>
                    )}
                    <div className="flex-1">
                      <p className="label">Student Profile Photo</p>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={()=>openCamera({ target: "profile" })} disabled={profilePhotoBusy || busy} className="btn-primary disabled:opacity-50">
                          {profilePhotoBusy?<Loader2 size={16} className="animate-spin"/>:<Camera size={16}/>} Capture
                        </button>
                        <button type="button" onClick={()=>profileUploadInputRef.current?.click()} disabled={profilePhotoBusy || busy} className="btn-secondary disabled:opacity-50">
                          <ImagePlus size={16}/> Upload
                        </button>
                        {activeProfilePhotoUrl&&<button type="button" onClick={()=>{clearPreparedProfilePhoto();updateField("profilePhotoUrl","");}} disabled={profilePhotoBusy || busy} className="btn-secondary text-rose-600 disabled:opacity-50"><Trash2 size={16}/> Remove</button>}
                      </div>
                      <input ref={profileCaptureInputRef} type="file" accept="image/*" capture="user" className="hidden" onChange={event=>void selectProfilePhoto(event.target.files?.[0])}/>
                      <input ref={profileUploadInputRef} type="file" accept="image/*" className="hidden" onChange={event=>void selectProfilePhoto(event.target.files?.[0])}/>
                      {profilePhotoMessage&&<p className={`mt-2 text-xs ${profilePhotoMessage.includes("ready")||profilePhotoMessage.includes("uploaded")?"text-emerald-600":"text-amber-700"}`}>{profilePhotoMessage}</p>}
                      <p className="mt-2 text-[10px] text-slate-400">Compressed locally for this device and uploaded only when the admission is submitted.</p>
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="First Name" required error={errors.firstName}>
                      <input {...input("firstName")} />
                    </Field>
                    <Field label="Middle Name" required error={errors.middleName}>
                      <input {...input("middleName")} />
                    </Field>
                    <Field label="Last Name" required error={errors.lastName}>
                      <input {...input("lastName")} />
                    </Field>
                    <Field label="Gender" required error={errors.gender}>
                      <select {...input("gender")}>
                        <option value="">Select gender</option>
                        <option>Female</option>
                        <option>Male</option>
                        <option>Other</option>
                      </select>
                    </Field>
                    <Field
                      label="Nationality"
                      required
                      error={errors.nationality}
                    >
                      <select {...input("nationality")}>
                        <option value="">Select nationality</option>
                        {data.nationality && !dataSettings.nationalities.includes(data.nationality) && (
                          <option>{data.nationality}</option>
                        )}
                        {dataSettings.nationalities.map((nationality) => (
                          <option key={nationality}>{nationality}</option>
                        ))}
                      </select>
                    </Field>
                    {/afghan/i.test(data.nationality) && (
                      <Field label="Family Number (BY Council)" required={!data.familyNumberPending} error={errors.familyNumber} wide>
                        <input
                          {...input("familyNumber")}
                          disabled={data.familyNumberPending}
                          placeholder="Enter Family Number issued by BY Council"
                        />
                        <div className="mt-3 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={data.familyNumberPending}
                            onClick={() => {
                              setData((current) => ({
                                ...current,
                                familyNumberPending: !current.familyNumberPending,
                                familyNumber: !current.familyNumberPending ? "" : current.familyNumber,
                              }));
                              setErrors((current) => {
                                const next = { ...current };
                                delete next.familyNumber;
                                return next;
                              });
                            }}
                            className={`relative h-6 w-11 rounded-full transition ${data.familyNumberPending ? "bg-primary" : "bg-slate-300"}`}
                          >
                            <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${data.familyNumberPending ? "left-6" : "left-1"}`} />
                          </button>
                          <span className="text-xs font-semibold text-slate-600">Family Number not available yet</span>
                          {data.familyNumberPending && <Badge tone="amber">Family Number Pending</Badge>}
                        </div>
                        <span className="mt-1 block text-[11px] text-slate-400">Add the number later by editing the student record when it becomes available.</span>
                      </Field>
                    )}
                    <Field label="B-Form / Focus Number" required={!data.bformPending} error={errors.bform} wide>
                      <input
                        value={formatNic(data.bform)}
                        onChange={(event) =>
                          updateField("bform", formatNic(event.target.value))
                        }
                        disabled={data.bformPending}
                        inputMode="numeric"
                        placeholder="42101-1234567-1"
                        className={`input ${errors.bform ? "border-rose-400 ring-2 ring-rose-100" : ""}`}
                      />
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={data.bformPending}
                          onClick={() => {
                            setData((current) => ({
                              ...current,
                              bformPending: !current.bformPending,
                              bform: !current.bformPending ? "" : current.bform,
                            }));
                            setErrors((current) => {
                              const next = { ...current };
                              delete next.bform;
                              return next;
                            });
                          }}
                          className={`relative h-6 w-11 rounded-full transition ${data.bformPending ? "bg-primary" : "bg-slate-300"}`}
                        >
                          <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${data.bformPending ? "left-6" : "left-1"}`} />
                        </button>
                        <span className="text-xs font-semibold text-slate-600">
                          B-Form number not available yet
                        </span>
                        {data.bformPending && <Badge tone="amber">B-Form Pending</Badge>}
                      </div>
                      <span className="mt-1 block text-[11px] text-slate-400">
                        Add the number later by editing the student record when it becomes available.
                      </span>
                    </Field>
                  </div>
                  <div className="rounded-xl border p-4">
                    <p className="label">Medical Condition / Allergy</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      {[
                        ["none", "No known medical condition/allergy"],
                        ["details", "Add medical details"],
                      ].map(([value, label]) => (
                        <label
                          key={value}
                          className={`flex flex-1 items-center gap-2 rounded-lg border p-3 text-xs font-semibold ${data.medicalOption === value ? "border-primary bg-blue-50" : "border-slate-200"}`}
                        >
                          <input
                            type="radio"
                            checked={data.medicalOption === value}
                            onChange={() =>
                              updateField(
                                "medicalOption",
                                value as "none" | "details",
                              )
                            }
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                    {data.medicalOption === "details" && (
                      <div className="mt-3">
                        <textarea
                          {...input("medicalDetails")}
                          rows={3}
                          placeholder="Medical condition, allergy, medication, or care instruction"
                        />
                        {errors.medicalDetails && (
                          <p className="mt-1 text-xs text-rose-600">
                            {errors.medicalDetails}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="section-title">Parent / Guardian</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Add the student&apos;s father and mother. If a parent&apos;s details are unknown, mark them unavailable; this will be saved with a warning. You can add other guardians too.
                    </p>
                  </div>
                  <div className="flex flex-col gap-4 rounded-xl border bg-slate-50 p-4 sm:flex-row sm:items-center">
                    {activeParentPhotoUrl ? (
                      <SecureImage
                        src={getDriveImageUrl(activeParentPhotoUrl)}
                        alt="Parent preview"
                        className="h-20 w-20 rounded-full border bg-white object-cover"
                      />
                    ) : (
                      <span className="grid h-20 w-20 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                        <UserRound size={30} />
                      </span>
                    )}
                    <div className="flex-1">
                      <p className="label">Main Parent Photo</p>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => openCamera({ target: "parent" })} disabled={parentPhotoBusy || busy} className="btn-primary disabled:opacity-50">
                          {parentPhotoBusy ? <Loader2 size={16} className="animate-spin" /> : <Camera size={16} />} Capture
                        </button>
                        <button type="button" onClick={() => parentUploadInputRef.current?.click()} disabled={parentPhotoBusy || busy} className="btn-secondary disabled:opacity-50">
                          <ImagePlus size={16} /> Upload
                        </button>
                        {activeParentPhotoUrl && (
                          <button type="button" onClick={() => { clearPreparedParentPhoto(); updateField("parentPhotoUrl", ""); }} disabled={parentPhotoBusy || busy} className="btn-secondary text-rose-600 disabled:opacity-50">
                            <Trash2 size={16} /> Remove
                          </button>
                        )}
                      </div>
                      <input ref={parentCaptureInputRef} type="file" accept="image/*" capture="user" className="hidden" onChange={(event) => void selectParentPhoto(event.target.files?.[0])} />
                      <input ref={parentUploadInputRef} type="file" accept="image/*" className="hidden" onChange={(event) => void selectParentPhoto(event.target.files?.[0])} />
                      {parentPhotoMessage && <p className={`mt-2 text-xs ${parentPhotoMessage.includes("ready") || parentPhotoMessage.includes("uploaded") ? "text-emerald-600" : "text-amber-700"}`}>{parentPhotoMessage}</p>}
                      <p className="mt-2 text-[10px] text-slate-400">Compressed locally for this device and uploaded only when the admission is submitted.</p>
                    </div>
                  </div>
                  <section className="rounded-xl border border-slate-200 p-4">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold">{data.parentRelationship || "Father"} Information</h4>
                      {data.parentInformationUnavailable && <p className="mt-1 text-xs text-amber-700">This parent will be saved with an unavailable-information warning.</p>}
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                      <input type="checkbox" checked={Boolean(data.parentInformationUnavailable)} onChange={(event) => setData((current) => ({ ...current, parentInformationUnavailable: event.target.checked, ...(event.target.checked ? { parentNicPending: false } : {}) }))} />
                      Information unavailable
                    </label>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label={`${data.parentRelationship || "Parent"} Full Name`}
                      required={!data.parentInformationUnavailable}
                      error={errors.parentFullName}
                    >
                      <input {...input("parentFullName")} />
                    </Field>
                    <Field
                      label="Relationship with Student"
                      required
                      error={errors.parentRelationship}
                    >
                      <select {...input("parentRelationship")}>
                        <option value="">Select Mother or Father</option>
                        <option>Mother</option>
                        <option>Father</option>
                      </select>
                    </Field>
                    <Field label="CNIC" required={!data.parentInformationUnavailable && !data.parentNicPending} error={errors.parentNic}>
                      <input
                        value={formatNic(data.parentNic)}
                        onChange={(event) =>
                          updateField(
                            "parentNic",
                            formatNic(event.target.value),
                          )
                        }
                        inputMode="numeric"
                        maxLength={15}
                        disabled={data.parentNicPending}
                        className={`input ${errors.parentNic ? "border-rose-400 ring-2 ring-rose-100" : ""}`}
                        placeholder="42101-1234567-1"
                      />
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={data.parentNicPending}
                          onClick={() => setData((current) => ({
                            ...current,
                            parentNicPending: !current.parentNicPending,
                            parentNic: current.parentNicPending ? current.parentNic : "",
                          }))}
                          className={`relative h-6 w-11 rounded-full transition ${data.parentNicPending ? "bg-primary" : "bg-slate-300"}`}
                        >
                          <span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${data.parentNicPending ? "left-6" : "left-1"}`} />
                        </button>
                        <span className="text-xs text-slate-600">Guardian NIC not available yet</span>
                        {data.parentNicPending && <Badge tone="amber">NIC Pending</Badge>}
                      </div>
                    </Field>
                    <Field
                      label="Primary Mobile Number (WhatsApp)"
                      required={!data.parentInformationUnavailable}
                      error={errors.parentPrimaryMobile}
                    >
                      <input {...input("parentPrimaryMobile")} type="tel" />
                    </Field>
                    <Field label="Email Address">
                      <input {...input("parentEmail")} type="email" />
                    </Field>
                    <Field label="Religious Qualification">
                      <select {...input("parentReligiousQualification")}>
                        <option value="">Select qualification</option>
                        {religiousQualifications.map((qualification) => (
                          <option key={qualification}>{qualification}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Secular Qualification">
                      <select {...input("parentSecularQualification")}>
                        <option value="">Select qualification</option>
                        {secularQualifications.map((qualification) => (
                          <option key={qualification}>{qualification}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Profession / Occupation" wide>
                      <input {...input("parentOccupation")} />
                    </Field>
                  </div>
                  </section>
                  {showSecondParent && (
                  <section className="rounded-xl border border-slate-200 p-4">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-bold">{data.secondaryParentRelationship || "Mother"} Information</h4>
                        {data.secondaryParentInformationUnavailable && <p className="mt-1 text-xs text-amber-700">This parent will be saved with an unavailable-information warning.</p>}
                      </div>
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                        <input type="checkbox" checked={Boolean(data.secondaryParentInformationUnavailable)} onChange={(event) => setData((current) => ({ ...current, secondaryParentInformationUnavailable: event.target.checked }))} />
                        Information unavailable
                      </label>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Field label={`${data.secondaryParentRelationship || "Parent"} Full Name`} required={!data.secondaryParentInformationUnavailable} error={errors.secondaryParentFullName}>
                        <input {...input("secondaryParentFullName")} />
                      </Field>
                      <Field label="Relationship with Student" required error={errors.secondaryParentRelationship}>
                        <select {...input("secondaryParentRelationship")}>
                          <option value="">Select Mother or Father</option>
                          <option>Mother</option>
                          <option>Father</option>
                        </select>
                      </Field>
                      <Field label="CNIC" required={!data.secondaryParentInformationUnavailable} error={errors.secondaryParentNic}>
                        <input
                          value={formatNic(data.secondaryParentNic)}
                          onChange={(event) =>
                            updateField(
                              "secondaryParentNic",
                              formatNic(event.target.value),
                            )
                          }
                          inputMode="numeric"
                          maxLength={15}
                          className={`input ${errors.secondaryParentNic ? "border-rose-400 ring-2 ring-rose-100" : ""}`}
                          placeholder="42101-1234567-1"
                        />
                      </Field>
                      <Field label="Primary Mobile Number (WhatsApp)" required={!data.secondaryParentInformationUnavailable} error={errors.secondaryParentPrimaryMobile}>
                        <input
                          {...input("secondaryParentPrimaryMobile")}
                          type="tel"
                        />
                      </Field>
                      <Field label="Email Address">
                        <input
                          {...input("secondaryParentEmail")}
                          type="email"
                        />
                      </Field>
                      <Field label="Religious Qualification">
                        <select
                          {...input("secondaryParentReligiousQualification")}
                        >
                          <option value="">Select qualification</option>
                          {religiousQualifications.map((qualification) => (
                            <option key={qualification}>{qualification}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Secular Qualification">
                        <select
                          {...input("secondaryParentSecularQualification")}
                        >
                          <option value="">Select qualification</option>
                          {secularQualifications.map((qualification) => (
                            <option key={qualification}>{qualification}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Profession / Occupation" wide>
                        <input {...input("secondaryParentOccupation")} />
                      </Field>
                    </div>
                  </section>
                  )}
                  <section className="space-y-4 border-t pt-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="text-sm font-bold">Additional Guardians</h4>
                        <p className="mt-1 text-xs text-slate-500">Add grandparents or other guardians when needed.</p>
                      </div>
                      <button type="button" onClick={addAdditionalGuardian} className="btn-secondary">
                        <Plus size={15} /> Add Guardian
                      </button>
                    </div>
                    {(data.additionalGuardians || []).map((guardian, index) => (
                      <div key={guardian.id} className="rounded-xl border border-slate-200 p-4">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                          <h5 className="text-sm font-bold">Additional Guardian {index + 1}</h5>
                          <div className="flex items-center gap-4">
                            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                              <input type="checkbox" checked={guardian.informationUnavailable} onChange={(event) => updateAdditionalGuardian(guardian.id, "informationUnavailable", event.target.checked)} />
                              Information unavailable
                            </label>
                            <button type="button" onClick={() => removeAdditionalGuardian(guardian.id)} className="text-xs font-semibold text-rose-600 hover:underline">Remove</button>
                          </div>
                        </div>
                        {guardian.informationUnavailable && <p className="mb-3 text-xs text-amber-700">This guardian will be saved with an unavailable-information warning.</p>}
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field label="Full Name" required={!guardian.informationUnavailable} error={errors[`additionalGuardian:${guardian.id}:fullName`]}>
                            <input className="input" value={guardian.fullName} onChange={(event) => updateAdditionalGuardian(guardian.id, "fullName", event.target.value)} />
                          </Field>
                          <Field label="Relationship with Student" required={!guardian.informationUnavailable} error={errors[`additionalGuardian:${guardian.id}:relationship`]}>
                            <select className="input" value={guardian.relationship} onChange={(event) => updateAdditionalGuardian(guardian.id, "relationship", event.target.value)}>
                              <option value="">Select relationship</option><option>Guardian</option><option>Grandparent</option><option>Aunt</option><option>Uncle</option><option>Other</option>
                            </select>
                          </Field>
                          <Field label="CNIC" required={!guardian.informationUnavailable && !guardian.nicPending} error={errors[`additionalGuardian:${guardian.id}:nic`]}>
                            <input className="input" value={formatNic(guardian.nic)} onChange={(event) => updateAdditionalGuardian(guardian.id, "nic", formatNic(event.target.value))} inputMode="numeric" maxLength={15} placeholder="42101-1234567-1" />
                          </Field>
                          <Field label="Primary Mobile Number (WhatsApp)" required={!guardian.informationUnavailable} error={errors[`additionalGuardian:${guardian.id}:primaryMobile`]}>
                            <input className="input" type="tel" value={guardian.primaryMobile} onChange={(event) => updateAdditionalGuardian(guardian.id, "primaryMobile", event.target.value)} />
                          </Field>
                          <Field label="Email Address"><input className="input" type="email" value={guardian.email} onChange={(event) => updateAdditionalGuardian(guardian.id, "email", event.target.value)} /></Field>
                          <Field label="Religious Qualification">
                            <select className="input" value={guardian.religiousQualification} onChange={(event) => updateAdditionalGuardian(guardian.id, "religiousQualification", event.target.value)}>
                              <option value="">Select qualification</option>{religiousQualifications.map((qualification) => <option key={qualification}>{qualification}</option>)}
                            </select>
                          </Field>
                          <Field label="Secular Qualification">
                            <select className="input" value={guardian.secularQualification} onChange={(event) => updateAdditionalGuardian(guardian.id, "secularQualification", event.target.value)}>
                              <option value="">Select qualification</option>{secularQualifications.map((qualification) => <option key={qualification}>{qualification}</option>)}
                            </select>
                          </Field>
                          <Field label="Profession / Occupation" wide><input className="input" value={guardian.occupation} onChange={(event) => updateAdditionalGuardian(guardian.id, "occupation", event.target.value)} /></Field>
                        </div>
                      </div>
                    ))}
                  </section>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="section-title">Address &amp; Documents</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Add the family address and emergency contact details.
                    </p>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field
                      label="Building / Society Name"
                      required
                      error={errors.building}
                    >
                      <select {...input("building")}>
                        <option value="">Select building / society</option>
                        {data.building &&
                          !dataSettings.buildings.includes(data.building) && (
                            <option>{data.building}</option>
                          )}
                        {dataSettings.buildings.map((name) => (
                          <option key={name}>{name}</option>
                        ))}
                      </select>
                      {dataSettings.buildings.length === 0 && (
                        <span className="mt-1 block text-[10px] text-amber-600">
                          Add building names in MIS Data Settings first.
                        </span>
                      )}
                    </Field>
                    <Field
                      label="Flat Number"
                      required
                      error={errors.flatNumber}
                    >
                      <input {...input("flatNumber")} />
                    </Field>
                    <Field label="Country" required error={errors.country}>
                      <select
                        value={data.country}
                        disabled={locationsLoading}
                        onChange={(event) =>
                          setData((current) => ({
                            ...current,
                            country: event.target.value,
                            city: "",
                          }))
                        }
                        className={`input ${errors.country ? "border-rose-400 ring-2 ring-rose-100" : ""}`}
                      >
                        <option value="">
                          {locationsLoading
                            ? "Loading countries..."
                            : "Select country"}
                        </option>
                        {availableLocations.map((location) => (
                          <option key={location.country}>
                            {location.country}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="City" required error={errors.city}>
                      <select
                        {...input("city")}
                        disabled={locationsLoading || !data.country}
                      >
                        <option value="">
                          {locationsLoading
                            ? "Loading cities..."
                            : "Select city"}
                        </option>
                        {(
                          availableLocations.find(
                            (location) => location.country === data.country,
                          )?.cities || []
                        ).map((name) => (
                          <option key={name}>{name}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  {locationsError && (
                    <p className="text-xs text-amber-600">{locationsError}</p>
                  )}
                  <div className="border-t pt-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <h4 className="text-sm font-bold">Emergency Contact</h4>
                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={data.emergencySameAsParent}
                          onClick={() =>
                            setData((current) => ({
                              ...current,
                              emergencySameAsParent:
                                !current.emergencySameAsParent,
                              ...(!current.emergencySameAsParent
                                ? {
                                    emergencyName: current.parentFullName,
                                    emergencyNumber:
                                      current.parentPrimaryMobile,
                                    emergencyRelationship:
                                      current.parentRelationship,
                                  }
                                : {}),
                            }))
                          }
                          className={`relative h-6 w-11 rounded-full transition ${data.emergencySameAsParent ? "bg-primary" : "bg-slate-300"}`}
                        >
                          <span
                            className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${data.emergencySameAsParent ? "left-6" : "left-1"}`}
                          />
                        </button>
                        Same as parent
                      </label>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                      <Field
                        label="Contact Name"
                        required
                        error={errors.emergencyName}
                      >
                        <input
                          {...input("emergencyName")}
                          disabled={data.emergencySameAsParent}
                        />
                      </Field>
                      <Field
                        label="Contact Number"
                        required
                        error={errors.emergencyNumber}
                      >
                        <input
                          {...input("emergencyNumber")}
                          type="tel"
                          disabled={data.emergencySameAsParent}
                        />
                      </Field>
                      <Field
                        label="Relationship"
                        required
                        error={errors.emergencyRelationship}
                      >
                        <input
                          {...input("emergencyRelationship")}
                          disabled={data.emergencySameAsParent}
                        />
                      </Field>
                    </div>
                  </div>
                  <div className="border-t pt-5">
                    <h4 className="mb-3 text-sm font-bold">Document Images</h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {([
                        "bform",
                        "parentNic",
                        ...(data.admissionType === "transfer" ? ["tc"] : []),
                      ] as DocumentKind[]).map((kind) => {
                        const prepared = preparedDocuments[kind];
                        const saved = data.documents.find((document) => document.kind === kind);
                        const previewUrl = prepared?.previewUrl || saved?.url || "";
                        return (
                          <div key={kind} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                            <p className="text-sm font-bold text-slate-800">{documentLabels[kind]}</p>
                            {previewUrl && <SecureImage src={getDriveImageUrl(previewUrl)} alt={`${documentLabels[kind]} preview`} className="mt-3 h-28 w-full rounded-lg border bg-white object-contain" />}
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button type="button" onClick={() => chooseDocument(kind, true)} disabled={Boolean(documentBusyKind) || busy} className="btn-primary disabled:opacity-50">
                                {documentBusyKind === kind ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />} Capture
                              </button>
                              <button type="button" onClick={() => chooseDocument(kind, false)} disabled={Boolean(documentBusyKind) || busy} className="btn-secondary disabled:opacity-50">
                                <ImagePlus size={15} /> Upload
                              </button>
                              {previewUrl && <button type="button" onClick={() => { removePreparedDocument(kind); removeSavedDocument(kind); }} disabled={Boolean(documentBusyKind) || busy} className="btn-secondary text-rose-600 disabled:opacity-50">
                                <Trash2 size={15} /> Remove
                              </button>}
                            </div>
                            <p className="mt-2 text-[10px] text-slate-400">Image only · compressed for this device · uploaded on final submit</p>
                          </div>
                        );
                      })}
                    </div>
                    <input ref={documentCaptureInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={event => void selectAdmissionDocument(event.target.files?.[0])} />
                    <input ref={documentUploadInputRef} type="file" accept="image/*" className="hidden" onChange={event => void selectAdmissionDocument(event.target.files?.[0])} />
                    {documentMessage && <p className={`mt-3 text-xs ${documentMessage.includes("ready") || documentMessage.includes("uploaded") ? "text-emerald-600" : "text-amber-700"}`}>{documentMessage}</p>}
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div className="border-t pt-5">
                    <h3 className="section-title">Secular Education</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Add the student&apos;s secular education details.
                    </p>
                    <label className="flex items-center justify-between rounded-xl border p-3">
                      <span className="text-sm font-semibold">
                        Attending secular school?
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={data.attendingSecularSchool}
                        onClick={() =>
                          setData((current) => ({
                            ...current,
                            attendingSecularSchool:
                              !current.attendingSecularSchool,
                            ...(!current.attendingSecularSchool
                              ? {}
                              : {
                                  schoolName: "",
                                  schoolClass: "",
                                  schoolBoard: "",
                                }),
                          }))
                        }
                        className={`relative h-6 w-11 rounded-full ${data.attendingSecularSchool ? "bg-primary" : "bg-slate-300"}`}
                      >
                        <span
                          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${data.attendingSecularSchool ? "left-6" : "left-1"}`}
                        />
                      </button>
                    </label>
                    {data.attendingSecularSchool && (
                      <div className="mt-4 grid gap-4 sm:grid-cols-3">
                        <Field
                          label="School / Institute Name"
                          required
                          error={errors.schoolName}
                        >
                          <select {...input("schoolName")}>
                            <option value="">Select school / institute</option>
                            {data.schoolName && !dataSettings.schools.includes(data.schoolName) && <option>{data.schoolName}</option>}
                            {dataSettings.schools.map((school) => <option key={school}>{school}</option>)}
                          </select>
                        </Field>
                        <Field
                          label="Current Class / Grade"
                          required
                          error={errors.schoolClass}
                        >
                          <select {...input("schoolClass")}>
                            <option value="">Select class / grade</option>
                            {data.schoolClass && !dataSettings.schoolClasses.includes(data.schoolClass) && <option>{data.schoolClass}</option>}
                            {dataSettings.schoolClasses.map((schoolClass) => <option key={schoolClass}>{schoolClass}</option>)}
                          </select>
                        </Field>
                        <Field label="Education System / Board">
                          <select {...input("schoolBoard")}>
                            <option value="">Select education system / board</option>
                            {data.schoolBoard && !dataSettings.educationBoards.includes(data.schoolBoard) && <option>{data.schoolBoard}</option>}
                            {dataSettings.educationBoards.map((board) => <option key={board}>{board}</option>)}
                          </select>
                        </Field>
                      </div>
                    )}
                  </div>
                  {false && <div className="border-t pt-5">
                    <h4 className="mb-3 text-sm font-bold">Document Images</h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          "bform",
                          "parentNic",
                          ...(data.admissionType === "transfer" ? ["tc"] : []),
                        ] as DocumentKind[]
                      ).map((kind) => {
                        const prepared = preparedDocuments[kind];
                        const saved = data.documents.find((document) => document.kind === kind);
                        const previewUrl = prepared?.previewUrl || saved?.url || "";
                        return <div key={kind} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <p className="text-sm font-bold text-slate-800">{documentLabels[kind]}</p>
                          {previewUrl&&<SecureImage src={getDriveImageUrl(previewUrl)} alt={`${documentLabels[kind]} preview`} className="mt-3 h-28 w-full rounded-lg border bg-white object-contain"/>}
                          <div className="mt-3 flex flex-wrap gap-2">
                            <button type="button" onClick={()=>chooseDocument(kind,true)} disabled={Boolean(documentBusyKind)||busy} className="btn-primary disabled:opacity-50">{documentBusyKind===kind?<Loader2 size={15} className="animate-spin"/>:<Camera size={15}/>} Capture</button>
                            <button type="button" onClick={()=>chooseDocument(kind,false)} disabled={Boolean(documentBusyKind)||busy} className="btn-secondary disabled:opacity-50"><ImagePlus size={15}/> Upload</button>
                            {previewUrl&&<button type="button" onClick={()=>{removePreparedDocument(kind);removeSavedDocument(kind);}} disabled={Boolean(documentBusyKind)||busy} className="btn-secondary text-rose-600 disabled:opacity-50"><Trash2 size={15}/> Remove</button>}
                          </div>
                          <p className="mt-2 text-[10px] text-slate-400">Image only · compressed for this device · uploaded on final submit</p>
                        </div>;
                      })}
                    </div>
                    <input ref={documentCaptureInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={event=>void selectAdmissionDocument(event.target.files?.[0])}/>
                    <input ref={documentUploadInputRef} type="file" accept="image/*" className="hidden" onChange={event=>void selectAdmissionDocument(event.target.files?.[0])}/>
                    {documentMessage&&<p className={`mt-3 text-xs ${documentMessage.includes("ready")||documentMessage.includes("uploaded")?"text-emerald-600":"text-amber-700"}`}>{documentMessage}</p>}
                  </div>}
                </div>
              )}

              {step === 5 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="section-title">Review &amp; Submit</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Confirm the information before creating the student
                      profile.
                    </p>
                  </div>
                  <ReviewSection
                    title="Admission Details"
                    step={1}
                    onEdit={setStep}
                    rows={[
                      [
                        "Admission Type",
                        admissionTypeLabel(data.admissionType),
                      ],
                      [
                        "Registration / SIRN",
                        data.srinPending ? (
                          <Badge tone="amber">SIRN Pending</Badge>
                        ) : (
                          data.registrationNumber
                        ),
                      ],
                      ["Admission Date", data.admissionDate],
                      ["Previous REC", data.previousRecName],
                    ]}
                  />
                  <ReviewSection
                    title="Student Details"
                    step={2}
                    onEdit={setStep}
                    rows={[
                      [
                        "Student",
                        [data.firstName, data.middleName, data.lastName]
                          .filter(Boolean)
                          .join(" "),
                      ],
                      ["Gender", data.gender],
                      ["Date of Birth", data.dateOfBirth],
                      ["Age", studentAge || "—"],
                      ["Nationality", data.nationality],
                      ["B-Form / Focus", data.bformPending ? "B-Form Pending" : data.bform],
                      [
                        "Medical",
                        data.medicalOption === "none"
                          ? "No known condition/allergy"
                          : "Medical details recorded",
                      ],
                    ]}
                  />
                  <ReviewSection
                    title="Parent Information"
                    step={3}
                    onEdit={setStep}
                    rows={[
                      ["Parent / Guardian", data.parentFullName],
                      ["Relationship", data.parentRelationship],
                      ["CNIC", formatNic(data.parentNic)],
                      [
                        "Mobile (WhatsApp)",
                        whatsappUrl(data.parentPrimaryMobile) ? (
                          <a href={whatsappUrl(data.parentPrimaryMobile)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                            {data.parentPrimaryMobile}
                          </a>
                        ) : data.parentPrimaryMobile,
                      ],
                      [
                        "Second Parent",
                        data.secondaryParentFullName || "Not added",
                      ],
                    ]}
                  />
                  <ReviewSection
                    title="Address & Documents"
                    step={4}
                    onEdit={setStep}
                    rows={[
                      [
                        "Address",
                        [
                          data.building,
                          data.flatNumber,
                          data.city,
                          data.country,
                        ]
                          .filter(Boolean)
                          .join(", "),
                      ],
                      [
                        "Emergency Contact",
                        `${data.emergencyName} · ${data.emergencyNumber} · ${data.emergencyRelationship}`,
                      ],
                    ]}
                  />
                  <ReviewSection
                    title="Education & Documents"
                    step={2}
                    onEdit={setStep}
                    rows={[
                      ["REC", data.recName],
                      [
                        "REC Class",
                        data.recClass,
                      ],
                      [
                        "Secular School",
                        data.attendingSecularSchool
                          ? `${data.schoolName} · ${data.schoolClass}`
                          : "Not attending",
                      ],
                      [
                        "Documents",
                        `${new Set([...data.documents.map((document) => document.kind), ...Object.keys(preparedDocuments)]).size} document image(s)`,
                      ],
                    ]}
                  />
                </div>
              )}
            </section>

            <aside
              className={`${mobileSummaryOpen ? "fixed inset-0 z-[90] flex items-end bg-slate-950/45 p-3" : "hidden"} lg:sticky lg:top-6 lg:z-auto lg:block lg:bg-transparent lg:p-0`}
              onClick={() => setMobileSummaryOpen(false)}
            >
              <div
                className="card max-h-[82dvh] w-full overflow-y-auto p-4 shadow-2xl lg:max-h-none lg:overflow-visible lg:shadow-sm"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="flex items-center gap-2">
                  <FileText size={18} className="text-primary" />
                  <h3 className="font-bold">Admission Summary</h3>
                  <button
                    type="button"
                    onClick={() => setMobileSummaryOpen(false)}
                    className="ml-auto grid h-9 w-9 place-items-center rounded-full border border-slate-200 text-slate-500 lg:hidden"
                    aria-label="Close admission summary"
                  >
                    <X size={17} />
                  </button>
                </div>
                <div className="mt-4 flex items-center gap-3 rounded-xl bg-slate-50 p-3">
                  {activeProfilePhotoUrl ? (
                    <SecureImage
                      src={getDriveImageUrl(activeProfilePhotoUrl)}
                      alt="Student"
                      className="h-14 w-14 rounded-full object-cover"
                    />
                  ) : (
                    <span className="grid h-14 w-14 place-items-center rounded-full bg-blue-100 text-primary">
                      <UserRound size={24} />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">
                      {[data.firstName, data.lastName]
                        .filter(Boolean)
                        .join(" ") || "Student not entered"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {data.recClass || "Class not assigned"}
                    </p>
                  </div>
                </div>
                <dl className="mt-4 space-y-3 text-xs">
                  {[
                    ["Admission Type", admissionTypeLabel(data.admissionType)],
                    [
                      "Student",
                      [data.firstName, data.lastName].filter(Boolean).join(" ") ||
                        "Not entered",
                    ],
                    ["Parent", data.parentFullName || "Not selected"],
                    ["Student Class", data.recClass || "Not assigned"],
                    ["Date of Birth", data.dateOfBirth || "Not entered"],
                    ["Age", studentAge || "Not calculated"],
                    [
                      "SIRN",
                      data.srinPending
                        ? "Pending"
                        : data.registrationNumber || "Not entered",
                    ],
                    ["Admission Date", data.admissionDate],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex justify-between gap-3 border-b pb-2"
                    >
                      <dt className="text-slate-400">{label}</dt>
                      <dd className="text-right font-semibold text-slate-700">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {draftId && (
                  <p className="mt-4 flex items-center gap-2 text-xs text-emerald-600">
                    <CheckCircle2 size={15} />
                    Draft saved
                  </p>
                )}
              </div>
            </aside>
          </div>

          <button
            type="button"
            onClick={() => setMobileSummaryOpen(true)}
            className="fixed bottom-24 right-4 z-30 grid h-11 w-11 place-items-center rounded-full bg-primary text-white shadow-xl shadow-blue-500/25 lg:hidden"
            aria-haspopup="dialog"
            aria-expanded={mobileSummaryOpen}
            aria-label="Open admission summary"
            title="Admission Summary"
          >
            <Eye size={16} />
          </button>

          <footer className="sticky bottom-[4.5rem] z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:static sm:shadow-none">
            <div className="flex gap-2">
              {!editingStudentId && (
                <button
                  type="button"
                  onClick={() => void saveDraft()}
                  disabled={busy}
                  className="btn-secondary"
                >
                  <Save size={15} />
                  {busy ? "Saving..." : "Save Draft"}
                </button>
              )}
              <button
                type="button"
                onClick={resetForm}
                className="btn-secondary"
              >
                Cancel
              </button>
            </div>
            <div className="flex gap-2">
              {step > 1 && (
                <button
                  type="button"
                  onClick={() => setStep((current) => current - 1)}
                  className="btn-secondary"
                >
                  <ArrowLeft size={15} />
                  Back
                </button>
              )}
              {editingStudentId && (
                <button
                  type="button"
                  onClick={() => void completeAdmission()}
                  disabled={busy}
                  className="btn-primary disabled:opacity-50"
                >
                  {busy ? "Submitting..." : "Submit Changes"}
                  <Check size={15} />
                </button>
              )}
              {step < steps.length ? (
                <button type="button" onClick={goNext} className="btn-primary">
                  Continue
                  <span className="hidden sm:inline"> to {steps[step]}</span>
                  <ArrowRight size={15} />
                </button>
              ) : !editingStudentId ? (
                <button
                  type="button"
                  onClick={() => void completeAdmission()}
                  disabled={busy}
                  className="btn-primary disabled:opacity-50"
                >
                  {busy
                    ? editingStudentId
                      ? "Updating..."
                      : "Submitting..."
                    : editingStudentId
                      ? "Update Student"
                      : "Submit Admission"}
                  <Check size={15} />
                </button>
              ) : null}
            </div>
          </footer>
        </div>
      )}

      {selectedParent && (
        <div className="fixed inset-0 z-[90] overflow-y-auto bg-slate-950/50 p-3 sm:p-4">
          <article className="mx-auto my-2 max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl sm:my-4">
            <header className="flex items-center justify-between gap-3 border-b bg-white p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-100 font-bold text-emerald-700">
                  {selectedParent.photoUrl ? (
                    <SecureImage src={getDriveImageUrl(selectedParent.photoUrl)} alt="" className="h-full w-full object-cover" />
                  ) : (
                    selectedParent.fullName.split(" ").map((part) => part[0]).slice(0, 2).join("")
                  )}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold">{selectedParent.fullName}</h2>
                  <p className="text-xs text-slate-500">{selectedParent.relationship} · {formatNic(selectedParent.nic)}</p>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedParent(null)} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100" aria-label="Close parent information">
                <X size={18} />
              </button>
            </header>
            <div className="space-y-4 p-4">
              {selectedParent.photoUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setImagePreview({
                      url: selectedParent.photoUrl,
                      alt: `${selectedParent.fullName} photo`,
                    })
                  }
                  className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
                >
                  <Eye size={15} /> View parent photo
                </button>
              )}
              <ProfileSection
                title="Parent / Guardian Information"
                rows={[
                  ["Full Name", selectedParent.fullName],
                  ["Relationship", selectedParent.relationship],
                  ["CNIC", formatNic(selectedParent.nic)],
                  ["Primary Mobile (WhatsApp)", whatsappUrl(selectedParent.primaryMobile) ? (
                    <a href={whatsappUrl(selectedParent.primaryMobile)} target="_blank" rel="noreferrer" className="text-primary hover:underline">{selectedParent.primaryMobile}</a>
                  ) : selectedParent.primaryMobile],
                  ["Email", selectedParent.email],
                  ["Religious Qualification", selectedParent.religiousQualification],
                  ["Secular Qualification", selectedParent.secularQualification],
                  ["Occupation", selectedParent.occupation],
                ]}
              />
              <ProfileSection
                title="Address & Emergency Contact"
                rows={[
                  ["Building / Society", selectedParent.building],
                  ["Flat Number", selectedParent.flatNumber],
                  ["Country", selectedParent.country],
                  ["City", selectedParent.city],
                  ["Emergency Contact", selectedParent.emergencyName],
                  ["Emergency Number", selectedParent.emergencyNumber],
                  ["Emergency Relationship", selectedParent.emergencyRelationship],
                ]}
              />
              <section className="overflow-hidden rounded-xl border border-slate-200">
                <h3 className="border-b bg-slate-50 px-4 py-3 text-sm font-bold">Linked Students</h3>
                <div className="divide-y">
                  {students.filter((student) => hasLinkedParent(student, selectedParent.id)).length ? (
                    students
                      .filter((student) => hasLinkedParent(student, selectedParent.id))
                      .map((student) => (
                        <button
                          type="button"
                          key={student.id}
                          onClick={() => { setSelectedParent(null); setSelectedStudent(student); }}
                          className="flex w-full items-center justify-between gap-3 p-3 text-left hover:bg-blue-50"
                        >
                          <span>
                            <span className="block text-sm font-semibold">{student.firstName} {student.lastName}</span>
                            <span className="block text-xs text-slate-500">{student.recClass} · {student.srinStatus === "pending" ? "SIRN Pending" : `SIRN ${student.registrationNumber}`}</span>
                          </span>
                          <Eye size={16} className="shrink-0 text-slate-500" />
                        </button>
                      ))
                  ) : (
                    <p className="p-4 text-sm text-slate-500">No linked students.</p>
                  )}
                </div>
              </section>
            </div>
          </article>
        </div>
      )}

      {selectedStudent && (
        <div className="fixed inset-0 z-[90] overflow-y-auto bg-slate-950/50 p-3 sm:p-4">
          <article className="mx-auto my-2 w-full max-w-2xl rounded-2xl bg-white shadow-2xl sm:my-4">
            <header className="relative border-b bg-white p-4 pr-14 sm:p-5 sm:pr-14">
              <div className="flex w-full min-w-0 items-center gap-3">
                {selectedStudent.profilePhotoUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      setImagePreview({
                        url: selectedStudent.profilePhotoUrl,
                        alt: `${selectedStudent.firstName} ${selectedStudent.lastName} photo`,
                      })
                    }
                    aria-label="Open student photo"
                  >
                    <SecureImage
                      src={getDriveImageUrl(selectedStudent.profilePhotoUrl)}
                      alt=""
                      className="h-20 w-20 rounded-full object-cover sm:h-24 sm:w-24"
                    />
                  </button>
                ) : (
                  <span className="grid h-20 w-20 place-items-center rounded-full bg-blue-100 text-xl font-bold text-primary sm:h-24 sm:w-24">
                    {selectedStudent.firstName[0]}
                    {selectedStudent.lastName[0]}
                  </span>
                )}
                <div className="min-w-0">
                  <h2 className="break-words text-xl font-bold leading-tight">
                    {selectedStudent.firstName} {selectedStudent.lastName}
                  </h2>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <Badge tone={selectedStudent.status === "Pending" ? "amber" : selectedStudent.status === "TC" ? "blue" : selectedStudent.status === "Active" ? "green" : "slate"}>
                      {selectedStudent.status}
                    </Badge>
                    <Badge
                      tone={
                        selectedStudent.srinStatus === "pending"
                          ? "amber"
                          : "blue"
                      }
                    >
                      {selectedStudent.srinStatus === "pending"
                        ? "SIRN Pending"
                        : selectedStudent.registrationNumber}
                    </Badge>
                  </div>
                </div>
              </div>
              <div className="mt-3 flex w-full flex-wrap items-center justify-start gap-2 border-t border-slate-100 pt-3 sm:justify-end">
                {selectedStudent.status === "Pending" && canApproveAdmissions && (
                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setApprovalRemarks("");
                      setApprovingStudent(selectedStudent);
                    }}
                    className="btn-primary px-2 sm:px-3"
                  >
                    <Check size={15} />
                    <span className="hidden sm:inline">Approve</span>
                  </button>
                )}
                {canWrite && (selectedStudent.status === "Active" || selectedStudent.status === "Not Active") && (
                  <button
                    type="button"
                    onClick={() => void toggleStudentStatus(selectedStudent)}
                    disabled={studentActionId === selectedStudent.id}
                    className="btn-secondary px-2 sm:px-3"
                  >
                    <span className="hidden sm:inline">
                      Mark {selectedStudent.status === "Active" ? "Not Active" : "Active"}
                    </span>
                    <span className="sm:hidden">
                      {selectedStudent.status === "Active" ? "N/A" : "A"}
                    </span>
                  </button>
                )}
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => editStudent(selectedStudent)}
                    className="btn-secondary"
                  >
                    <Pencil size={15} />
                    <span className="hidden sm:inline">Edit</span>
                  </button>
                )}
                {person?.lead && selectedStudent.status !== "TC" && (
                  <button
                    type="button"
                    onClick={() => void moveToTc(selectedStudent)}
                    disabled={studentActionId === selectedStudent.id}
                    className="grid h-9 w-9 place-items-center rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                    aria-label="Move student to TC"
                    title="Move to TC Students"
                  >
                    <FileText size={16} />
                  </button>
                )}
                {person?.lead && selectedStudent.status === "TC" && (
                  <>
                    <button
                      type="button"
                      onClick={() => editTcInformation(selectedStudent)}
                      disabled={studentActionId === selectedStudent.id}
                      className="btn-secondary disabled:opacity-50"
                      title="Edit issued TC information"
                    >
                      <FilePenLine size={15} />
                      <span className="hidden sm:inline">Edit TC</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => requestRestoreTcStudent(selectedStudent)}
                      disabled={studentActionId === selectedStudent.id}
                      className="btn-secondary text-emerald-700 disabled:opacity-50"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => void permanentlyDeleteTcStudent(selectedStudent)}
                      disabled={studentActionId === selectedStudent.id}
                      className="grid h-9 w-9 place-items-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                      aria-label="Permanently delete TC student"
                      title="Permanently delete TC student"
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => printStudentAdmissionReport(selectedStudent)}
                  className="btn-secondary px-2 sm:px-3"
                  title="Print or save student admission report as PDF"
                >
                  <Download size={15} />
                  <span className="hidden sm:inline">PDF Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100 sm:right-5 sm:top-5"
                  aria-label="Close student information"
                >
                  <X size={18} />
                </button>
              </div>
            </header>
            <h3 className="border-y border-slate-200 bg-slate-50 px-5 py-3 text-sm font-bold text-slate-900 sm:px-6">
              Student Information
            </h3>
            <div className="grid gap-x-8 px-5 py-3 text-sm sm:grid-cols-2 sm:px-6">
              {[
                ["Admission Date", selectedStudent.admissionDate],
                [
                  "Admission Type",
                  admissionTypeLabel(selectedStudent.admissionType),
                ],
                ["REC Class", selectedStudent.recClass],
                ["Registration Number / SIRN", selectedStudent.srinStatus === "pending" ? "Pending" : selectedStudent.registrationNumber],
                ["Status", selectedStudent.status],
                ["Date of Birth", selectedStudent.dateOfBirth],
                ["Age", calculateAgeOnDate(selectedStudent.dateOfBirth, todayInPakistan())],
                ["Gender", selectedStudent.gender],
                ["Nationality", selectedStudent.nationality],
                ["B-Form / Focus Number", selectedStudent.bformPending ? "B-Form Pending" : formatNic(selectedStudent.bform)],
                ["Parent / Guardian", selectedStudent.parentFullName],
                [
                  "Primary Mobile (WhatsApp)",
                  whatsappUrl(selectedStudent.parentPrimaryMobile) ? (
                    <a href={whatsappUrl(selectedStudent.parentPrimaryMobile)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                      {selectedStudent.parentPrimaryMobile}
                    </a>
                  ) : selectedStudent.parentPrimaryMobile,
                ],
                [
                  "Address",
                  [
                    selectedStudent.building,
                    selectedStudent.flatNumber,
                    selectedStudent.city,
                    selectedStudent.country,
                  ]
                    .filter(Boolean)
                    .join(", "),
                ],
                ["School / Grade", [selectedStudent.schoolName, selectedStudent.schoolClass].filter(Boolean).join(" · ")],
                ["Emergency Contact", [selectedStudent.emergencyName, selectedStudent.emergencyNumber].filter(Boolean).join(" · ")],
                [
                  "Family Members",
                  students
                    .filter(
                      (item) =>
                        item.id !== selectedStudent.id &&
                        item.parentIds?.some((id) =>
                          selectedStudent.parentIds?.includes(id),
                        ),
                    )
                    .map((item) => `${item.firstName} ${item.lastName}`)
                    .join(", ") || "None",
                ],
              ].map(([label, value]) => (
                <div key={String(label)} className="min-w-0 border-b border-slate-100 py-2">
                  <span className="font-bold text-slate-800">{label}: </span>
                  <span className="break-words text-slate-600">{value || "—"}</span>
                </div>
              ))}
            </div>
            <div className="space-y-4 border-t border-slate-200 p-4 sm:px-6">
              <ProfileSection
                title="Admission Details"
                compact
                rows={[
                  ["Previous REC", selectedStudent.previousRecName],
                  ["Previous City", selectedStudent.previousCity],
                  ["Transfer Certificate Number", selectedStudent.tcNumber],
                  ["Leaving Date", selectedStudent.leavingDate],
                  ["Transfer Reason", selectedStudent.transferReason],
                  ["Reason without TC", selectedStudent.withoutTcReason],
                ]}
              />
              {selectedStudent.status === "TC" && (
                <ProfileSection
                  title="Issued Transfer Certificate"
                  compact
                  rows={[
                    ["TC Number", selectedStudent.issuedTcNumber],
                    ["Going to REC", selectedStudent.tcDestinationRec],
                    ["Reason for TC", selectedStudent.tcIssueReason],
                  ]}
                />
              )}
              {selectedStudent.parentPhotoUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setImagePreview({
                      url: selectedStudent.parentPhotoUrl,
                      alt: `${selectedStudent.parentFullName || "Main parent"} photo`,
                    })
                  }
                  className="inline-flex items-center gap-3 rounded-xl border bg-slate-50 p-3 hover:border-primary"
                >
                  <SecureImage
                    src={getDriveImageUrl(selectedStudent.parentPhotoUrl)}
                    alt="Main parent"
                    className="h-16 w-16 rounded-full object-cover"
                  />
                  <span className="text-sm font-semibold">View main parent photo</span>
                </button>
              )}
              {selectedStudent.parentPhotoUrl && (
                <button type="button" onClick={() => void downloadPrivateStorageObject(selectedStudent.parentPhotoUrl, `${selectedStudent.parentFullName || "Parent"}-photo.webp`).catch(() => setError("Unable to download this photo."))} className="btn-secondary">
                  <Download size={15} /> Download photo
                </button>
              )}
              <ProfileSection
                title={`${selectedStudent.parentRelationship || "Primary Parent"} Information`}
                compact
                rows={[
                  ["Information Status", selectedStudent.parentInformationUnavailable ? "Information unavailable" : "Provided"],
                  ["CNIC", formatNic(selectedStudent.parentNic)],
                  ["Email", selectedStudent.parentEmail],
                  [
                    "Religious Qualification",
                    selectedStudent.parentReligiousQualification,
                  ],
                  [
                    "Secular Qualification",
                    selectedStudent.parentSecularQualification,
                  ],
                  ["Occupation", selectedStudent.parentOccupation],
                ]}
              />
              <ProfileSection
                title={`${selectedStudent.secondaryParentRelationship || "Second Parent"} Information`}
                compact
                rows={[
                  ["Full Name", selectedStudent.secondaryParentFullName],
                  ["Information Status", selectedStudent.secondaryParentInformationUnavailable ? "Information unavailable" : "Provided"],
                  ["CNIC", formatNic(selectedStudent.secondaryParentNic)],
                  [
                    "Primary Mobile (WhatsApp)",
                    whatsappUrl(selectedStudent.secondaryParentPrimaryMobile) ? (
                      <a href={whatsappUrl(selectedStudent.secondaryParentPrimaryMobile)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        {selectedStudent.secondaryParentPrimaryMobile}
                      </a>
                    ) : selectedStudent.secondaryParentPrimaryMobile,
                  ],
                  ["Email", selectedStudent.secondaryParentEmail],
                  [
                    "Religious Qualification",
                    selectedStudent.secondaryParentReligiousQualification,
                  ],
                  [
                    "Secular Qualification",
                    selectedStudent.secondaryParentSecularQualification,
                  ],
                  ["Occupation", selectedStudent.secondaryParentOccupation],
                ]}
              />
              {(selectedStudent.additionalGuardians || []).length > 0 && (
                <ProfileSection
                  title="Additional Guardians"
                  compact
                  rows={(selectedStudent.additionalGuardians || []).flatMap((guardian, index) => [
                    [`Guardian ${index + 1}`, guardian.informationUnavailable ? "Information unavailable" : guardian.fullName],
                    [`Guardian ${index + 1} Relationship`, guardian.relationship],
                    [`Guardian ${index + 1} CNIC`, guardian.nicPending ? "Pending" : formatNic(guardian.nic)],
                    [`Guardian ${index + 1} Mobile`, guardian.primaryMobile],
                  ])}
                />
              )}
              <ProfileSection
                title="Address & Emergency Contact"
                compact
                rows={[
                  ["Emergency Contact", selectedStudent.emergencyName],
                  ["Emergency Number", selectedStudent.emergencyNumber],
                  [
                    "Emergency Relationship",
                    selectedStudent.emergencyRelationship,
                  ],
                  [
                    "Same as Primary Parent",
                    selectedStudent.emergencySameAsParent ? "Yes" : "No",
                  ],
                ]}
              />
              <ProfileSection
                title="Education"
                compact
                rows={[
                  ["Religious Education Centre", selectedStudent.recName],
                  [
                    "Attending Secular School",
                    selectedStudent.attendingSecularSchool ? "Yes" : "No",
                  ],
                  ["Board", selectedStudent.schoolBoard],
                ]}
              />
            </div>
            {selectedStudent.documents?.length > 0 && (
              <div className="border-t p-4">
                <h3 className="mb-3 text-sm font-bold">Documents</h3>
                <div className="flex flex-wrap gap-2">
                  {selectedStudent.documents.map((document) => (
                    <span key={document.kind} className="inline-flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setImagePreview({
                          url: document.url,
                          alt: document.name || documentLabels[document.kind],
                        })
                      }
                      className="btn-secondary"
                    >
                      <FileText size={15} />
                      {document.name || documentLabels[document.kind]}
                    </button>
                    <button type="button" onClick={() => void downloadPrivateStorageObject(document.url, `${document.name || documentLabels[document.kind]}.webp`).catch(() => setError("Unable to download this document."))} className="btn-secondary">
                      <Download size={15} /> Download
                    </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </article>
        </div>
      )}
      {cameraMode && (
        <div
          className="fixed inset-0 z-[105] grid place-items-center bg-slate-950/70 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Capture photo"
        >
          <article className="w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <header className="flex items-center justify-between gap-3 border-b p-4">
              <div>
                <h2 className="text-lg font-bold">
                  {cameraMode.target === "profile"
                    ? "Capture Student Photo"
                    : cameraMode.target === "parent"
                      ? "Capture Parent Photo"
                      : `Capture ${documentLabels[cameraMode.kind]}`}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Camera photo will be compressed before final submit.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCamera}
                className="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100"
                aria-label="Close camera"
              >
                <X size={18} />
              </button>
            </header>
            <div className="bg-slate-950 p-3">
              <video
                ref={cameraVideoRef}
                className="aspect-video w-full rounded-xl bg-black object-contain"
                playsInline
                muted
              />
              <canvas ref={cameraCanvasRef} className="hidden" />
            </div>
            {cameraMessage && (
              <p className="mx-4 mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-700">
                {cameraMessage}
              </p>
            )}
            <footer className="flex flex-wrap justify-end gap-2 p-4">
              <button type="button" onClick={switchCamera} className="btn-secondary sm:hidden">
                <SwitchCamera size={15} />
                {cameraFacing === "user" ? "Use Back Camera" : "Use Front Camera"}
              </button>
              <button type="button" onClick={closeCamera} className="btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                onClick={captureCameraPhoto}
                disabled={Boolean(cameraMessage)}
                className="btn-primary disabled:opacity-50"
              >
                <Camera size={15} />
                Use Photo
              </button>
            </footer>
          </article>
        </div>
      )}
      {imagePreview && (
        <div
          className="fixed inset-0 z-[110] grid place-items-center bg-slate-950/80 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={imagePreview.alt}
          onClick={() => setImagePreview(null)}
        >
          <div
            className="relative max-h-[94dvh] max-w-5xl overflow-hidden rounded-2xl bg-white p-2 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setImagePreview(null)}
              className="absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-slate-950/70 text-white hover:bg-slate-950"
              aria-label="Close image preview"
            >
              <X size={20} />
            </button>
            <SecureImage
              src={getDriveImageUrl(imagePreview.url)}
              alt={imagePreview.alt}
              className="max-h-[90dvh] max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
      {tcIssueStudent && (
        <div className="fixed inset-0 z-[110] grid place-items-center bg-slate-950/55 p-4">
          <article className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{tcIssueStudent.status === "TC" ? "Edit Issued TC Information" : "Issue Transfer Certificate"}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {tcIssueStudent.firstName} {tcIssueStudent.lastName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setTcIssueStudent(null); setError(""); }}
                className="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100"
                aria-label="Close transfer certificate form"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={issueTransferCertificate} className="mt-5 space-y-4">
              <label className="block">
                <span className="label">TC Number <span className="text-rose-500">*</span></span>
                <input
                  autoFocus
                  required
                  className="input"
                  value={tcIssueForm.tcNumber}
                  onChange={(event) => setTcIssueForm((current) => ({ ...current, tcNumber: event.target.value }))}
                  placeholder="Enter transfer certificate number"
                />
              </label>
              <label className="block">
                <span className="label">Going to REC <span className="text-rose-500">*</span></span>
                <input
                  required
                  className="input"
                  value={tcIssueForm.destinationRec}
                  onChange={(event) => setTcIssueForm((current) => ({ ...current, destinationRec: event.target.value }))}
                  placeholder="Enter destination REC"
                />
              </label>
              <label className="block">
                <span className="label">Reason for TC <span className="text-rose-500">*</span></span>
                <textarea
                  required
                  rows={4}
                  className="input resize-y"
                  value={tcIssueForm.reason}
                  onChange={(event) => setTcIssueForm((current) => ({ ...current, reason: event.target.value }))}
                  placeholder="Enter the reason for issuing this TC"
                />
              </label>
              {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setTcIssueStudent(null); setError(""); }} className="btn-secondary">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={studentActionId === tcIssueStudent.id || !tcIssueForm.tcNumber.trim() || !tcIssueForm.destinationRec.trim() || !tcIssueForm.reason.trim()}
                  className="btn-primary disabled:opacity-50"
                >
                  <FileText size={15} />
                  {studentActionId === tcIssueStudent.id
                    ? (tcIssueStudent.status === "TC" ? "Saving..." : "Issuing...")
                    : (tcIssueStudent.status === "TC" ? "Save Changes" : "Issue TC")}
                </button>
              </div>
            </form>
          </article>
        </div>
      )}
      {tcRestoreStudent && (
        <div className="fixed inset-0 z-[110] grid place-items-center bg-slate-950/55 p-4">
          <article className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Restore Student</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {tcRestoreStudent.firstName} {tcRestoreStudent.lastName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setTcRestoreStudent(null); setError(""); }}
                className="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100"
                aria-label="Close restore form"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={restoreTcStudent} className="mt-5 space-y-4">
              <label className="block">
                <span className="label">Reason for restoration <span className="text-rose-500">*</span></span>
                <textarea
                  autoFocus
                  required
                  rows={4}
                  className="input resize-y"
                  value={tcRestoreReason}
                  onChange={(event) => setTcRestoreReason(event.target.value)}
                  placeholder="Enter why this student is being restored"
                />
              </label>
              {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setTcRestoreStudent(null); setError(""); }} className="btn-secondary">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={studentActionId === tcRestoreStudent.id || !tcRestoreReason.trim()}
                  className="btn-primary disabled:opacity-50"
                >
                  <Check size={15} />
                  {studentActionId === tcRestoreStudent.id ? "Restoring..." : "Restore Student"}
                </button>
              </div>
            </form>
          </article>
        </div>
      )}
      {approvingStudent && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/55 p-4">
          <article className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Approve Admission</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {approvingStudent.firstName} {approvingStudent.lastName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApprovingStudent(null)}
                className="grid h-9 w-9 place-items-center rounded-lg hover:bg-slate-100"
                aria-label="Close approval"
              >
                <X size={18} />
              </button>
            </div>
            <label className="mt-5 block">
              <span className="label">
                Headteacher / Assistant Headteacher Remarks <span className="text-rose-500">*</span>
              </span>
              <textarea
                value={approvalRemarks}
                onChange={(event) => setApprovalRemarks(event.target.value)}
                rows={5}
                className="input resize-none"
                placeholder="Enter remarks before final approval..."
                autoFocus
              />
            </label>
            {error && (
              <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setApprovingStudent(null)} className="btn-secondary">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void approveAdmission()}
                disabled={studentActionId === approvingStudent.id || !approvalRemarks.trim()}
                className="btn-primary disabled:opacity-50"
              >
                <Check size={15} />
                {studentActionId === approvingStudent.id ? "Approving..." : "Final Approve"}
              </button>
            </div>
          </article>
        </div>
      )}
      {studentExcelRows && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4">
          <article className="w-full max-w-5xl rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div><h2 className="text-lg font-bold">Review Excel Student Upload</h2><p className="mt-1 text-sm text-slate-500">These rows will be created in Student Data using the supplied SIRN. Student ID will be generated by the portal. Warning signs will remain until the record is corrected.</p></div>
              <button type="button" onClick={() => setStudentExcelRows(null)} className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500" aria-label="Close"><X size={16} /></button>
            </div>
            {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-700">Upload failed: {error}</p>}
            <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-slate-50 p-3 text-sm"><span className="block text-xs text-slate-500">Rows</span><strong>{studentExcelRows.length}</strong></div><div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><span className="block text-xs text-amber-700">Rows with warnings</span><strong>{studentExcelRows.filter((row) => row.warnings.length).length}</strong></div><div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><span className="block text-xs text-emerald-700">No detected warnings</span><strong>{studentExcelRows.filter((row) => !row.warnings.length).length}</strong></div></div>
            <div className="mt-4 max-h-[48vh] overflow-auto rounded-xl border border-slate-200"><table className="min-w-full text-left text-xs"><thead className="sticky top-0 bg-slate-100 text-[10px] uppercase tracking-wide text-slate-600"><tr><th className="px-3 py-2">Status</th><th className="px-3 py-2">SIRN</th><th className="px-3 py-2">Student</th><th className="px-3 py-2">Class</th><th className="px-3 py-2">Warnings / Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{studentExcelRows.map((row) => { const existing = existingStudentForExcelRow(row); return <tr key={row.rowNumber} className={row.warnings.length ? "bg-amber-50/60" : ""}><td className="px-3 py-2">{row.warnings.length ? <span className="inline-flex items-center gap-1 font-bold text-amber-700"><AlertTriangle size={14} /> Warning</span> : <span className="inline-flex items-center gap-1 font-bold text-emerald-700"><CheckCircle2 size={14} /> Ready</span>}</td><td className="px-3 py-2 font-bold">{row.data.registrationNumber || "Missing"}</td><td className="px-3 py-2">{[row.data.firstName, row.data.middleName, row.data.lastName].filter(Boolean).join(" ") || "Unnamed"}</td><td className="px-3 py-2"><select className="input min-w-32 py-1 text-xs" value={row.data.recClass} onChange={(event) => changeImportedClass(row.rowNumber, event.target.value)}><option value="">Select class</option>{defaultAdmissionAgeCriteria.map((item) => <option key={item.className} value={item.className}>{item.className}</option>)}</select></td><td className="max-w-xl px-3 py-2 text-amber-900"><div>{row.warnings.length ? row.warnings.join(" ") : "No detected warning."}</div><div className="mt-2 flex flex-wrap gap-2">{existing && <button type="button" onClick={() => setSrinComparisonRow(row)} className="rounded-lg border border-primary/30 bg-blue-50 px-2 py-1 font-bold text-primary hover:bg-blue-100">Compare & update existing student</button>}<button type="button" onClick={() => cancelImportedRow(row.rowNumber)} className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 font-bold text-rose-700 hover:bg-rose-100">Cancel row</button></div></td></tr>; })}</tbody></table></div>
            <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => setStudentExcelRows(null)} className="btn-secondary">Cancel</button><button type="button" onClick={() => void applyStudentExcel()} disabled={studentExcelBusy} className="btn-primary disabled:opacity-50">{studentExcelBusy ? "Uploading..." : `Upload ${studentExcelRows.length} Student${studentExcelRows.length === 1 ? "" : "s"}`}</button></div>
          </article>
        </div>
      )}

      {srinComparisonRow && comparisonExistingStudent && (
        <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/60 p-4">
          <article className="max-h-[90vh] w-full max-w-5xl overflow-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold">Compare duplicate SIRN</h2>
                <p className="mt-1 text-sm text-slate-500">This SIRN already belongs to an existing student. Review both records before updating.</p>
              </div>
              <button type="button" onClick={() => setSrinComparisonRow(null)} className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500" aria-label="Close comparison"><X size={16} /></button>
            </div>
            <div className="mt-5 overflow-hidden rounded-xl border border-slate-200">
              <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
                <div className="px-3 py-3">Field</div>
                <div className="border-l border-slate-200 px-3 py-3 text-primary">Uploaded data</div>
                <div className="border-l border-slate-200 px-3 py-3">Existing student</div>
              </div>
              {comparisonFields.map(([label, incoming, existing]) => {
                const changed = incoming.trim() !== existing.trim();
                return <div key={label} className="grid grid-cols-3 border-b border-slate-100 text-sm last:border-0">
                  <div className="bg-slate-50 px-3 py-3 font-semibold text-slate-600">{label}</div>
                  <div className={`border-l border-slate-100 px-3 py-3 ${changed ? "bg-amber-50 font-semibold text-amber-900" : "text-slate-700"}`}>{incoming || "—"}</div>
                  <div className={`border-l border-slate-100 px-3 py-3 ${changed ? "bg-blue-50 font-semibold text-blue-900" : "text-slate-700"}`}>{existing || "—"}</div>
                </div>;
              })}
            </div>
            {error && <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button type="button" onClick={() => { setSrinComparisonRow(null); setError(""); }} className="btn-secondary">Cancel</button>
              <button type="button" onClick={() => void updateExistingFromExcel(srinComparisonRow)} disabled={studentExcelBusy} className="btn-primary disabled:opacity-50">{studentExcelBusy ? "Updating..." : "Update existing student"}</button>
            </div>
          </article>
        </div>
      )}

      {studentImportRows && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/50 p-4">
          <article className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold">Review Student Data Upload</h2>
            <p className="mt-2 text-sm text-slate-500">{studentImportRows.length} matching student record(s) will be updated. Student IDs not found were skipped.</p>
            <div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setStudentImportRows(null)} className="btn-secondary">Cancel</button><button type="button" onClick={() => void applyStudentImport()} disabled={studentImportBusy} className="btn-primary disabled:opacity-50">{studentImportBusy ? "Applying..." : "Approve & Apply"}</button></div>
          </article>
        </div>
      )}
    </div>
  );
}
