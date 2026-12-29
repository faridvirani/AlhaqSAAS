export type AccessRights = {
  allReadOnly?: boolean;
  academic: boolean;
  events: boolean;
  approveAdmissions?: boolean;
  portfolios: Record<string, boolean>;
  portfolioPermissions?: Record<string, "read" | "write">;
};
export type Person = {
  id: string;
  name: string;
  position: string;
  code: string;
  permission?: string;
  lead?: boolean;
  email?: string;
  authUid?: string;
  accessRights?: AccessRights;
};
export type PersonDirectoryEntry = Pick<Person, "id" | "name" | "position" | "code">;
export type StudentBorrowerEntry = {
  id: string;
  firstName: string;
  middleName: string;
  lastName: string;
  recClass: string;
  schoolClass: string;
  status: string;
  profilePhotoUrl: string;
};
export type StaffDirectoryEntry = {
  id: string;
  category: string;
  firstName: string;
  fatherName: string;
  surname: string;
  occupation: string;
  photoUrl: string;
  active: boolean;
};
export type EventItem = {
  id: string;
  title: string;
  date: string;
  day: string;
  time: string;
  start: string;
  end: string;
  location: string;
  status: string;
  role?: string;
  required: number;
  description: string;
  expected: number;
  services: string[];
  portfolioSections: string[];
  people: string[];
  album?: string;
  createdBy?: string;
  createdByName?: string;
  createdByPosition?: string;
  createdByUid?: string;
  category?: "mine" | "required" | "other";
};
export type AvdBooking = {
  id: string;
  dateOfRequest: string;
  dateOfExecution: string;
  year: number;
  month: number;
  executionPhase: string;
  task: string;
  requiredServices: string[];
  bookingOf: string;
  bookingDescription: string;
  numberOrPrints: string;
  requestedBy: string;
  domain: string;
  portfolioTeacher: string;
  classSection: string;
  otherDetails: string;
  serviceProvider: string;
  reportEnteredBy: string;
  createdAt: number;
  createdByUid: string;
};
export type RitualProceedingPerson = {
  id?: string;
  type?: "Student" | "HR";
  name: string;
  detail?: string;
};
export type RitualProceedingRow = {
  people: RitualProceedingPerson[];
  turn: string;
  remarks: string;
};
export type RitualProceeding = {
  id: string;
  date: string;
  rows: RitualProceedingRow[];
  createdAt: number;
  updatedAt: number;
  createdByUid: string;
  updatedByUid: string;
};
export type RitualDataSettings = {
  turnOptions: string[];
  singleEntryTurnOptions: string[];
};
export type AvdDataSettings = {
  bookingOf: string[];
  classSection: string[];
};
export type LeadDataSettings = {
  recClasses: string[];
  schoolClasses: string[];
  recQualifications: string[];
  secularQualifications: string[];
  studentClassAgeCriteria: string[];
  portfolio: string[];
};
export type AcademicClassSection = {
  id: string;
  name: string;
  classIds: string[];
};
export type AcademicTimetableSlot = { subjectId: string; subjectName: string };
export type AcademicClassTimetable = {
  classId: string;
  className: string;
  days: string[];
  slots: Record<string, AcademicTimetableSlot>;
  updatedAt: number;
  updatedByUid: string;
};
export type LibraryBook = {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryCode: string;
  code: string;
  name: string;
  publisher?: string;
  language?: "Urdu" | "English" | "Other" | string;
  author: string;
  romanName?: string;
  createdAt: number;
  createdByUid: string;
  deleted?: boolean;
};
export function normalizeLibraryBookCode(code: string) {
  const normalized = code.trim().toUpperCase();
  const separator = normalized.lastIndexOf("-");
  if (separator < 0) return normalized;
  const prefix = normalized.slice(0, separator);
  const suffix = normalized.slice(separator + 1);
  return /^\d+$/.test(suffix) ? `${prefix}-${suffix.replace(/^0+(?=\d)/, "")}` : normalized;
}
export type LibraryCategory = {
  id: string;
  name: string;
  code: string;
  aliases?: string[];
  createdAt: number;
  createdByUid: string;
};
export type LibraryIssue = {
  id: string;
  bookId: string;
  bookCode: string;
  bookName: string;
  borrowerId: string;
  borrowerName: string;
  borrowerType: "Student" | "HR";
  borrowerClass?: string;
  issueDate: string;
  dueDate: string;
  returnedAt?: number;
  returnedDate?: string;
  returnNote?: string;
  createdAt: number;
  createdByUid: string;
};
export const defaultAvdBookingOf = ["Prayer Hall", "Multipurpose Room"];
export const defaultAvdClassSections = [
  "IBTEDA",
  "KG-I",
  "KG-II",
  "Library",
  "Class 1",
  "Class 2",
  "Class 3",
  "Class 4",
  "Class 5",
  "Class 6",
  "Class 7",
  "Class 8",
  "Class 9",
  "Class 10",
  "HRE-I",
  "Class 12",
];
export type EventFollowUp = {
  eventId: string;
  summary: string;
  comment: string;
  actualAttendance: number;
  issues: string;
  improvements: string;
  album: string;
  submittedBy: string;
  submittedAt: number;
};
export type CurriculumProgress = {
  classId: string;
  row: number;
  theme: string;
  topic: string;
  date: string;
  progress: "" | "IP" | "C";
  deleted?: boolean;
  updatedAt: number;
  updatedByUid: string;
};
export type ObservationRemark = "" | "E" | "G" | "S" | "NA";
export type ObservationComponent = { name: string; remark: ObservationRemark };
export type SfcObservation = {
  id: string;
  date: string;
  recName: string;
  teacherName: string;
  classId: string;
  className: string;
  theme: string;
  topic: string;
  components: ObservationComponent[];
  overallComments: string;
  observerName: string;
  headTeacherName: string;
  createdAt: number;
  createdByUid: string;
};
export type ClassroomRating = "" | "1" | "2" | "3" | "4";
export type ClassroomObservationIndicator = {
  section: string;
  name: string;
  rating: ClassroomRating;
};
export type ClassroomObservation = {
  id: string;
  date: string;
  teacherName: string;
  recName: string;
  className: string;
  theme: string;
  topic: string;
  duration: string;
  indicators: ClassroomObservationIndicator[];
  strengths: string;
  areasForImprovement: string;
  agreedAction: string;
  observerName: string;
  createdAt: number;
  createdByUid: string;
};
export type ResourceLink = { id: string; label: string; href: string };
export type ResourceGroup = {
  id: string;
  title: string;
  links: ResourceLink[];
  deleted?: boolean;
};
export type HrRecord = {
  id: string;
  category: string;
  firstName: string;
  fatherName: string;
  motherName: string;
  surname: string;
  cnic: string;
  dateOfBirth: string;
  contactNumber: string;
  email: string;
  nationality: string;
  building: string;
  flatNumber: string;
  occupation: string;
  attendedSchool: string;
  qualification: string;
  lastRecQualification: string;
  recQualification: string;
  gender: string;
  schoolReason: string;
  professionalExperience: string;
  documentUrl: string;
  photoUrl: string;
  irn: string;
  previousRec: string;
  active: boolean;
  createdAt: number;
  createdByUid: string;
};
export type DeletedHrRecord = HrRecord & {
  deletedAt: number;
  deletedByUid: string;
  deleteReason: string;
};
export const normalizeHrCategories = (value?: string | null) =>
  String(value ?? "").replace(/(^|,)(\s*)retual(?=\s*(?:,|$))/gi, "$1$2RITUAL");
export type AdmissionType = "new" | "transfer" | "other";
export type AdmissionDocument = {
  kind: "bform" | "parentNic" | "tc" | "other";
  name: string;
  type: string;
  size: number;
  url: string;
};
export type AdditionalAdmissionGuardian = {
  id: string;
  fullName: string;
  relationship: string;
  nic: string;
  nicPending: boolean;
  primaryMobile: string;
  alternateMobile: string;
  email: string;
  religiousQualification: string;
  secularQualification: string;
  occupation: string;
  informationUnavailable: boolean;
};
export type AdmissionFormData = {
  admissionType: AdmissionType;
  registrationNumber: string;
  srinPending: boolean;
  admissionDate: string;
  previousRecName: string;
  previousCity: string;
  tcNumber: string;
  leavingDate: string;
  transferReason: string;
  withoutTcReason: string;
  firstName: string;
  middleName: string;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  nationality: string;
  familyNumber: string;
  familyNumberPending: boolean;
  bform: string;
  bformPending: boolean;
  medicalOption: "none" | "details";
  medicalDetails: string;
  profilePhotoUrl: string;
  parentPhotoUrl: string;
  parentId: string;
  secondaryParentIds: string[];
  parentFullName: string;
  parentRelationship: string;
  parentInformationUnavailable?: boolean;
  parentNic: string;
  parentNicPending: boolean;
  parentPrimaryMobile: string;
  parentAlternateMobile: string;
  parentEmail: string;
  parentReligiousQualification: string;
  parentSecularQualification: string;
  parentOccupation: string;
  secondaryParentFullName: string;
  secondaryParentRelationship: string;
  secondaryParentInformationUnavailable?: boolean;
  secondaryParentNic: string;
  secondaryParentPrimaryMobile: string;
  secondaryParentAlternateMobile: string;
  secondaryParentEmail: string;
  secondaryParentReligiousQualification: string;
  secondaryParentSecularQualification: string;
  secondaryParentOccupation: string;
  additionalGuardians?: AdditionalAdmissionGuardian[];
  building: string;
  flatNumber: string;
  block: string;
  country: string;
  city: string;
  emergencySameAsParent: boolean;
  emergencyName: string;
  emergencyNumber: string;
  emergencyRelationship: string;
  recName: string;
  recClass: string;
  recSection: string;
  attendingSecularSchool: boolean;
  schoolName: string;
  schoolClass: string;
  schoolBoard: string;
  documents: AdmissionDocument[];
};
export type ParentGuardian = {
  id: string;
  photoUrl: string;
  normalizedNic: string;
  fullName: string;
  relationship: string;
  nic: string;
  primaryMobile: string;
  alternateMobile: string;
  email: string;
  religiousQualification: string;
  secularQualification: string;
  occupation: string;
  building: string;
  flatNumber: string;
  block: string;
  country: string;
  city: string;
  emergencyName: string;
  emergencyNumber: string;
  emergencyRelationship: string;
  createdAt: number;
  updatedAt: number;
};
export type PpepParent = ParentGuardian & {
  childName: string;
  className: string;
  studentIds: string[];
};
export type MisAttendanceSessionSetting = { id: string; name: string; durationHours: number };
export const defaultMisAttendanceSessions: MisAttendanceSessionSetting[] = [
  { id: "1", name: "S.F.C", durationHours: 2 },
  { id: "2", name: "Curriculum", durationHours: 2.5 },
];
export type AccessDataSettings = {
  firstQuarterStartMonth: number;
  quarterlyRequiredHours: { q1: number; q2: number; q3: number; q4: number };
  approachOptions: string[];
  approachReasonOptions: string[];
};
export const defaultAccessDataSettings: AccessDataSettings = {
  firstQuarterStartMonth: 1,
  quarterlyRequiredHours: { q1: 20, q2: 20, q3: 20, q4: 16 },
  approachOptions: ["Not approached", "Approached"],
  approachReasonOptions: ["Attendance follow-up", "Access support", "Eligibility discussion", "Other"],
};
export type AccessQuarterReason = { reason: string; reasonDetails: string };
export type AccessStudentTracking = {
  quarterReasons: { q1: AccessQuarterReason; q2: AccessQuarterReason; q3: AccessQuarterReason; q4: AccessQuarterReason };
  approachStatus: string;
  approachReason: string;
  approachReasonDetails: string;
};
export type MisDataSettings = {
  buildings: string[];
  locations: { country: string; cities: string[] }[];
  nationalities: string[];
  schools: string[];
  schoolClasses: string[];
  educationBoards: string[];
  secularQualifications: string[];
  recQualifications: string[];
  ageCriteria: { className: string; age: number }[];
  attendanceSessions?: MisAttendanceSessionSetting[];
};
export const defaultAdmissionNationalities = ["Pakistani"];
export const defaultRecQualifications = ["HRE-I", "HRE-II", "ARE"];
export const defaultAdmissionBuildings = [
  "Abbas Square",
  "Adeel Arcade",
  "Adnan Centre",
  "Al Haq Corner",
  "Al Javed Plaza",
  "Al Kiran",
  "Al Mustafa Tower",
  "Al Nazar Centre",
  "Ali Appartments",
  "Ali Corner",
  "Ali Height",
  "Alika Centre",
  "Alina Centre",
  "Anarkali Appartments",
  "Cresent Plaza",
  "Deluxe Centre",
  "Deluxe Plaza",
  "Fareed Arcade",
  "Federal B Area ALHAQ corner",
  "Gulshan-e-Ali Phase 2",
  "Gulshan-e-Zulekha",
  "Jubilee Centre",
  "Karim Plaza Phase 1",
  "Karim Plaza Phase 2",
  "Karim Plaza Phase 3",
  "Karim Plaza Phase 4",
  "Momin Centre",
  "Momin Palace",
  "Mubarak Centre",
  "Naimat Square",
  "Noorani Garden",
  "Paradise Appartments",
  "Prime Centre",
  "Prince Corner",
  "Prince Plaza",
  "Ruby Centre",
  "Sana Terrace",
  "Silver Garden",
  "United Plaza",
];

export function mergeAdmissionBuildings(buildings: string[] = []) {
  const merged = new Map<string, string>();
  [...defaultAdmissionBuildings, ...buildings].forEach((name) => {
    const trimmed = name.trim();
    if (trimmed && !merged.has(trimmed.toLowerCase())) {
      merged.set(trimmed.toLowerCase(), trimmed);
    }
  });
  return Array.from(merged.values()).sort((a, b) => a.localeCompare(b));
}

export const defaultSchoolClasses = [
  "Playgroup",
  "Nursery",
  "KG-I",
  "KG-II",
  ...Array.from({ length: 12 }, (_, index) => `Class ${index + 1}`),
  "College",
  "University",
];
export const defaultEducationBoards = [
  "Matriculation",
  "Cambridge",
  "IB",
  "Aga Khan University Examination Board",
];
export const defaultSecularQualifications = [
  "None",
  "Below Matric",
  "Matric",
  "Intermediate",
  "Bachelor",
  "Master",
  "MPhil",
  "PhD",
];
export const defaultAdmissionAgeCriteria = [
  { className: "IBT", age: 2 },
  { className: "Nursery", age: 3 },
  { className: "KG-I", age: 4 },
  { className: "KG-II", age: 5 },
  ...Array.from({ length: 10 }, (_, index) => ({
    className: `Class ${index + 1}`,
    age: index + 6,
  })),
  { className: "HRE-I", age: 17 },
  { className: "HRE-II", age: 18 },
];
export const defaultLeadDataSettings: LeadDataSettings = {
  recClasses: defaultAdmissionAgeCriteria.map((criterion) =>
    criterion.className.replace(/^Class\s+/i, ""),
  ),
  schoolClasses: [],
  recQualifications: [],
  secularQualifications: [],
  studentClassAgeCriteria: [],
  portfolio: [],
};
export const defaultAcademicClassSections: AcademicClassSection[] = [
  { id: "ecd", name: "E.C.D", classIds: ["ibteda", "nursery", "kg-i", "kg-ii"] },
  { id: "lps", name: "LPS", classIds: ["class-1", "class-2", "class-3"] },
  { id: "ups", name: "UPS", classIds: ["class-4", "class-5", "class-6"] },
  { id: "step", name: "STEP", classIds: ["class-7", "class-8", "class-9", "class-10", "class-11"] },
  { id: "hre", name: "HRE", classIds: ["hre-ii"] },
];
export type StudentAdmission = AdmissionFormData & {
  id: string;
  normalizedBform: string;
  normalizedSrin: string;
  srinStatus: "assigned" | "pending";
  parentIds: string[];
  status: "Pending" | "Active" | "Not Active" | "TC";
  approvalRemarks?: string;
  approvedAt?: number;
  approvedByUid?: string;
  approvedByName?: string;
  approvedByPosition?: string;
  movedToTcAt?: number;
  movedToTcByUid?: string;
  movedToTcByName?: string;
  restoredFromTcAt?: number;
  restoredFromTcByUid?: string;
  restoredFromTcByName?: string;
  tcRestoreReason?: string;
  issuedTcNumber?: string;
  tcDestinationRec?: string;
  tcIssueReason?: string;
  createdAt: number;
  updatedAt: number;
  createdByUid: string;
};
export type PpepParticipant = {
  id: string;
  parentId?: string;
  name: string;
  contact: string;
  childName: string;
  className?: string;
  studentIds?: string[];
  attendance: "Present" | "Absent" | "Not marked";
  studentAttendance?: Record<string, "Present" | "Absent" | "Not marked">;
  sessionOnly?: boolean;
};
export type PpepSession = {
  id: string;
  date: string;
  title: string;
  speakerName?: string;
  audioVideoLink?: string;
  picturesLink?: string;
  topic: string;
  notes: string;
  overallFeedback?: string;
  participants: PpepParticipant[];
  selectedSections?: string[];
  createdAt: number;
  createdByUid: string;
};
export type WaezSessionStudent = {
  id: string;
  name: string;
  className: string;
};
export type WaezSession = {
  id: string;
  topic: string;
  module?: string;
  theme?: string;
  speakerName: string;
  feedback?: string;
  date: string;
  attendees: WaezSessionStudent[];
  /** Students in the eligible roster who did not attend the session. */
  absentees?: WaezSessionStudent[];
  attendanceRecorded?: boolean;
  /** Legacy property from the first Waez Session draft. */
  students?: WaezSessionStudent[];
  createdAt: number;
  createdByUid: string;
};
export type AdmissionDraft = {
  id: string;
  data: AdmissionFormData;
  createdAt: number;
  updatedAt: number;
  createdByUid: string;
};
export const people: Person[] = [];
export const events: EventItem[] = [];
export const emptyEvent: EventItem = {
  id: "",
  title: "",
  date: "",
  day: "",
  time: "",
  start: "",
  end: "",
  location: "",
  status: "",
  required: 0,
  description: "",
  expected: 0,
  services: [],
  portfolioSections: [],
  people: [],
};
export const getEvent = (id: string) =>
  events.find((e) => e.id === id) || emptyEvent;
export const initials = (name: string) =>
  name
    .split(" ")
    .map((x) => x[0])
    .slice(0, 2)
    .join("");
export const eventCreatorLabel = (event: EventItem) =>
  `Created by ${event.createdByName || "Not recorded"} • ${event.createdByPosition || "Position not recorded"}`;
