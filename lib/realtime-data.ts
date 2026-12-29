import {
  get,
  endAt,
  limitToLast,
  onValue,
  orderByKey,
  push,
  query,
  remove,
  ref,
  runTransaction,
  startAt,
  set,
  Unsubscribe,
  update,
} from "firebase/database";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
} from "firebase/auth";
import { deleteApp, initializeApp } from "firebase/app";
import { auth, firebaseConfig, realtimeDb } from "./firebase";
import {
  AdmissionDraft,
  AdmissionFormData,
  AccessDataSettings,
  AcademicClassSection,
  AcademicClassTimetable,
  AccessQuarterReason,
  AccessStudentTracking,
  AvdBooking,
  AvdDataSettings,
  defaultAvdBookingOf,
  defaultAvdClassSections,
  ClassroomObservation,
  CurriculumProgress,
  defaultAccessDataSettings,
  defaultMisAttendanceSessions,
  DeletedHrRecord,
  EventFollowUp,
  EventItem,
  HrRecord,
  MisDataSettings,
  MisAttendanceSessionSetting,
  ParentGuardian,
  PpepParent,
  PpepSession,
  LibraryBook,
  LibraryIssue,
  LibraryCategory,
  LeadDataSettings,
  Person,
  PersonDirectoryEntry,
  RitualProceeding,
  RitualProceedingRow,
  RitualDataSettings,
  ResourceGroup,
  SfcObservation,
  StudentAdmission,
  WaezSession,
  defaultAdmissionAgeCriteria,
  defaultLeadDataSettings,
  defaultAcademicClassSections,
  normalizeHrCategories,
  normalizeLibraryBookCode,
  mergeAdmissionBuildings,
  defaultAdmissionNationalities,
  defaultEducationBoards,
  defaultRecQualifications,
  defaultSecularQualifications,
  defaultSchoolClasses,
} from "./data";
import { deriveEventStatus, pakistanToday } from "./pakistan-time";
import { deleteFirebaseUpload } from "./firebase-storage-upload";

type RawEvent = Partial<Omit<EventItem, "id" | "day" | "time" | "required">> & {
  people?: string[];
};
const normalizePosition = (value: string) => {
  const position = value.trim(),
    key = position.toLowerCase(),
    compactKey = key.replace(/[\s-]+/g, "");
  return key === "teacher"
    ? "Teacher"
    : key === "headteacher" || key === "head teacher" || key === "ht"
      ? "Headteacher"
      : ["assistantheadteacher", "asstheadteacher"].includes(compactKey)
        ? "Assistant Headteacher"
      : position;
};
export function subscribeEvents(
  callback: (items: EventItem[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "events"),
    (snapshot) => {
      const value = snapshot.val() as Record<string, RawEvent> | null;
      const items = Object.entries(value || {}).map(([id, e]) => {
        const item = {
          id,
          title: e.title || "",
          date: e.date || "",
          day: e.date
            ? e.date.slice(8, 10) +
              " " +
              new Date(`${e.date}T00:00:00`)
                .toLocaleString("en", { month: "short" })
                .toUpperCase()
            : "",
          time: [e.start, e.end].filter(Boolean).join(" – "),
          start: e.start || "",
          end: e.end || "",
          location: e.location || "",
          status: "Upcoming",
          required: e.people?.length || 0,
          description: e.description || "",
          expected: e.expected || 0,
          services: e.services || [],
          portfolioSections: e.portfolioSections || [],
          people: e.people || [],
          album: e.album || "",
          createdBy: e.createdBy || "",
          createdByUid: e.createdByUid || "",
          createdByName: e.createdByName || "",
          createdByPosition: e.createdByPosition || "",
        } satisfies EventItem;
        item.status = deriveEventStatus(item);
        return item;
      });
      callback(items.sort((a, b) => a.date.localeCompare(b.date)));
      void syncPublicEvents(items).catch(() => {});
    },
    (error) => onError?.(error.message),
  );
}

export function subscribePublicEvents(
  callback: (items: EventItem[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) { onError?.("Firebase is not configured."); return () => {}; }
  return onValue(ref(realtimeDb, "publicEvents"), (snapshot) => {
    const value = snapshot.val() as Record<string, Pick<EventItem, "title" | "date" | "start" | "end" | "location" | "createdByName" | "createdByPosition">> | null;
    const items = Object.entries(value || {}).map(([id, item]) => {
      const event = { id, title: item.title || "", date: item.date || "", day: "", time: [item.start, item.end].filter(Boolean).join(" – "), start: item.start || "", end: item.end || "", location: item.location || "", status: "Upcoming" as EventItem["status"], required: 0, description: "", expected: 0, services: [], portfolioSections: [], people: [], album: "", createdBy: "", createdByUid: "", createdByName: item.createdByName || "", createdByPosition: item.createdByPosition || "" } satisfies EventItem;
      event.status = deriveEventStatus(event);
      return event;
    });
    callback(items.sort((a, b) => a.date.localeCompare(b.date)));
  }, (error) => onError?.(error.message));
}

async function syncPublicEvents(events: EventItem[]) {
  if (!realtimeDb || !auth?.currentUser) return;
  const user = auth.currentUser;
  const profile = (await get(ref(realtimeDb, `userProfiles/${user.uid}`))).val() as Person | null;
  const canWrite = Boolean(profile?.lead || (!profile?.accessRights?.allReadOnly && profile?.accessRights?.events));
  if (!canWrite) return;
  const projection = Object.fromEntries(events.map((event) => [event.id, { title: event.title, date: event.date, start: event.start, end: event.end, location: event.location, createdByName: event.createdByName, createdByPosition: event.createdByPosition }]));
  await set(ref(realtimeDb, "publicEvents"), projection);
}

export function subscribeFollowUps(
  callback: (items: EventFollowUp[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "eventFollowUps"),
    (snapshot) => {
      const value = snapshot.val() as Record<
        string,
        Omit<EventFollowUp, "eventId">
      > | null;
      callback(
        Object.entries(value || {}).map(([eventId, item]) => ({
          eventId,
          ...item,
        })),
      );
    },
    (error) => onError?.(error.message),
  );
}

export async function saveFollowUp(
  eventId: string,
  data: Omit<EventFollowUp, "eventId" | "submittedAt">,
) {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  await set(ref(realtimeDb, `eventFollowUps/${eventId}`), {
    ...data,
    submittedAt: Date.now(),
  });
}

export function subscribePeople(
  callback: (items: Person[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "people"),
    (snapshot) => {
      const value = snapshot.val() as Record<string, Omit<Person, "id">> | null;
      const people = Object.entries(value || {}).map(([id, p]) => ({ id, ...p }));
      callback(people);
      if (auth?.currentUser) void replacePeopleDirectory(people).catch(() => {});
    },
    (error) => onError?.(error.message),
  );
}

export function subscribeCurrentPerson(
  uid: string,
  callback: (person: Person | null) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback(null);
    return () => {};
  }
  const database = realtimeDb;
  let stopPerson: Unsubscribe = () => {};
  const stopProfile = onValue(ref(database, `userProfiles/${uid}`), (profileSnapshot) => {
    stopPerson();
    const profile = profileSnapshot.val() as Pick<Person, "lead" | "position" | "email" | "accessRights"> & { personId?: string } | null;
    if (!profile?.personId) {
      callback(null);
      return;
    }
    stopPerson = onValue(ref(database, `people/${profile.personId}`), (personSnapshot) => {
      const record = personSnapshot.val() as Omit<Person, "id"> | null;
      callback(record ? { id: profile.personId!, ...record, ...profile } : null);
    }, (error) => onError?.(error.message));
  }, (error) => onError?.(error.message));
  return () => { stopProfile(); stopPerson(); };
}

export function subscribePeopleDirectory(
  callback: (items: PersonDirectoryEntry[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) { onError?.("Firebase is not configured."); return () => {}; }
  return onValue(ref(realtimeDb, "peopleDirectory"), (snapshot) => {
    const value = snapshot.val() as Record<string, Omit<PersonDirectoryEntry, "id">> | null;
    callback(Object.entries(value || {}).map(([id, item]) => ({ id, name: item.name || "", position: item.position || "", code: item.code || "" })));
  }, (error) => onError?.(error.message));
}

export async function replacePeopleDirectory(people: Person[]) {
  if (!realtimeDb || !auth?.currentUser) return;
  const entries = Object.fromEntries(people.map(({ id, name, position, code }) => [id, { name, position, code }]));
  await set(ref(realtimeDb, "peopleDirectory"), entries);
}

export async function savePerson(data: Omit<Person, "id">) {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  const created = push(ref(realtimeDb, "people"));
  await set(created, { ...data, createdAt: Date.now() });
  if (!created.key) throw new Error("Firebase did not return a person ID.");
  return created.key;
}

export function subscribeResourceGroups(
  callback: (items: ResourceGroup[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "importantLinks/groups"),
    (snapshot) => {
      const value = snapshot.val() as Record<
        string,
        Omit<ResourceGroup, "id">
      > | null;
      callback(
        Object.entries(value || {}).map(([id, group]) => ({
          id,
          title: group.title || "",
          links: Array.isArray(group.links) ? group.links : [],
          deleted: group.deleted === true,
        })),
      );
    },
    (error) => onError?.(error.message),
  );
}

export async function saveResourceGroup(group: ResourceGroup) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, `importantLinks/groups/${group.id}`), {
    title: group.title.trim(),
    links: group.links,
    deleted: Boolean(group.deleted),
  });
}

export async function createResourceGroup(title: string) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const created = push(ref(realtimeDb, "importantLinks/groups"));
  if (!created.key) throw new Error("Firebase did not return a heading ID.");
  await set(created, { title: title.trim(), links: [], deleted: false });
  return created.key;
}

export function subscribeHrRecords(
  callback: (items: HrRecord[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "portfolio/mis/hrData"),
    (snapshot) => {
      const value = snapshot.val() as Record<
        string,
        Omit<HrRecord, "id"> & { address?: string }
      > | null;
      const records = Object.entries(value || {})
          .map(([id, item]) => ({
            id,
            ...item,
            category: normalizeHrCategories(item.category),
            previousRec: item.previousRec || "",
            building: item.building || item.address || "",
            flatNumber: item.flatNumber || "",
            lastRecQualification: item.lastRecQualification || "",
            recQualification: item.recQualification || "",
            active: item.active !== false,
          }))
          .sort((a, b) => b.createdAt - a.createdAt);
      callback(records);
      void syncStaffDirectory(records).catch(() => {});
    },
    (error) => onError?.(error.message),
  );
}

async function mayWriteMisDirectories() {
  const user = auth?.currentUser;
  if (!realtimeDb || !user) return false;
  const snapshot = await get(ref(realtimeDb, `userProfiles/${user.uid}`));
  const profile = snapshot.val() as Person | null;
  const permission = profile?.accessRights?.portfolioPermissions?.mis;
  return Boolean(profile?.lead || (!profile?.accessRights?.allReadOnly && (permission === "write" || (permission === undefined && profile?.accessRights?.portfolios?.mis === true))));
}

async function syncStaffDirectory(records: HrRecord[]) {
  if (!realtimeDb || !(await mayWriteMisDirectories())) return;
  const directory = Object.fromEntries(records.map((record) => [record.id, {
    category: record.category || "",
    firstName: record.firstName || "",
    fatherName: record.fatherName || "",
    surname: record.surname || "",
    occupation: record.occupation || "",
    photoUrl: record.photoUrl || "",
    active: record.active !== false,
  }]));
  const path = ref(realtimeDb, "staffDirectory");
  const current = (await get(path)).val() || {};
  if (JSON.stringify(current) !== JSON.stringify(directory)) await set(path, directory);
}

export function subscribeStaffDirectory(
  callback: (items: HrRecord[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) { onError?.("Firebase is not configured."); return () => {}; }
  return onValue(ref(realtimeDb, "staffDirectory"), (snapshot) => {
    const value = snapshot.val() as Record<string, Partial<HrRecord>> | null;
    callback(Object.entries(value || {}).map(([id, item]) => ({
      id, category: normalizeHrCategories(item.category), firstName: item.firstName || "", fatherName: item.fatherName || "",
      surname: item.surname || "", occupation: item.occupation || "", photoUrl: item.photoUrl || "", active: item.active !== false,
      motherName: "", cnic: "", dateOfBirth: "", contactNumber: "", email: "", nationality: "", building: "", flatNumber: "",
      attendedSchool: "", qualification: "", lastRecQualification: "", recQualification: "", gender: "", schoolReason: "",
      professionalExperience: "", documentUrl: "", irn: "", previousRec: "", createdAt: 0, createdByUid: "",
    })));
  }, (error) => onError?.(error.message));
}

export async function saveHrRecord(
  data: Omit<HrRecord, "id" | "createdAt" | "createdByUid">,
  id?: string,
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const cnic = data.cnic.trim();
  const normalizedCnic = cnic.replace(/\D/g, "");
  const records = await get(ref(realtimeDb, "portfolio/mis/hrData"));
  const existingRecords = (records.val() || {}) as Record<
    string,
    Omit<HrRecord, "id">
  >;
  const existingCnic = id
    ? existingRecords[id]?.cnic?.replace(/\D/g, "") || ""
    : "";
  const cnicWasChanged = !id || existingCnic !== normalizedCnic;
  const duplicate = cnicWasChanged
    ? Object.entries(existingRecords).find(
        ([recordId, record]) =>
          normalizedCnic &&
          recordId !== id &&
          record.cnic?.replace(/\D/g, "") === normalizedCnic,
      )
    : undefined;
  if (duplicate) {
    throw new Error(
      "A registration record already exists with this CNIC / B-Form / ID number.",
    );
  }
  const recordData = { ...data, cnic, category: normalizeHrCategories(data.category) };
  if (id) {
    await update(ref(realtimeDb, `portfolio/mis/hrData/${id}`), recordData);
    return id;
  }
  const created = push(ref(realtimeDb, "portfolio/mis/hrData"));
  await set(created, {
    ...recordData,
    createdAt: Date.now(),
    createdByUid: auth.currentUser.uid,
  });
  if (!created.key) throw new Error("Firebase did not return an HR record ID.");
  return created.key;
}

export function subscribeAvdBookings(
  callback: (items: AvdBooking[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "portfolio/avd/bookings"),
    (snapshot) => {
      const value = snapshot.val() as Record<string, Omit<AvdBooking, "id">> | null;
      callback(
        Object.entries(value || {})
          .map(([id, item]) => ({ id, ...item, requiredServices: item.requiredServices || [] }))
          .sort((a, b) => b.dateOfRequest.localeCompare(a.dateOfRequest) || b.createdAt - a.createdAt),
      );
    },
    (error) => onError?.(error.message),
  );
}

export async function saveAvdBooking(
  data: Omit<AvdBooking, "id" | "createdAt" | "createdByUid">,
  id?: string,
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const record = {
    ...data,
    year: Number(data.year) || 0,
    month: Number(data.month) || 0,
  };
  if (id) {
    await update(ref(realtimeDb, `portfolio/avd/bookings/${id}`), record);
    return id;
  }
  const created = push(ref(realtimeDb, "portfolio/avd/bookings"));
  if (!created.key) throw new Error("Firebase did not return an AVD booking ID.");
  await set(ref(realtimeDb, `portfolio/avd/bookings/${created.key}`), {
    ...record,
    createdAt: Date.now(),
    createdByUid: auth.currentUser.uid,
  });
  return created.key;
}

export async function deleteAvdBooking(id: string) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, `portfolio/avd/bookings/${id}`), null);
}

export function subscribeRitualProceedings(
  callback: (items: RitualProceeding[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "portfolio/ritual/proceedings"),
    (snapshot) => {
      const value = snapshot.val() as Record<string, Partial<RitualProceeding>> | null;
      callback(
        Object.entries(value || {})
          .map(([id, item]) => ({
            id,
            date: item.date || id,
            rows: Array.isArray(item.rows) ? item.rows : [],
            createdAt: Number(item.createdAt) || 0,
            updatedAt: Number(item.updatedAt) || 0,
            createdByUid: item.createdByUid || "",
            updatedByUid: item.updatedByUid || "",
          }))
          .sort((a, b) => b.date.localeCompare(a.date)),
      );
    },
    (error) => onError?.(error.message),
  );
}

export async function saveRitualProceeding(
  data: { date: string; rows: RitualProceedingRow[] },
  existing?: RitualProceeding,
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date))
    throw new Error("Choose a valid proceeding date.");
  const uid = auth.currentUser.uid;
  const now = Date.now();
  await set(ref(realtimeDb, `portfolio/ritual/proceedings/${data.date}`), {
    date: data.date,
    rows: data.rows,
    createdAt: existing?.createdAt || now,
    createdByUid: existing?.createdByUid || uid,
    updatedAt: now,
    updatedByUid: uid,
  });
  return data.date;
}

export function subscribeRitualDataSettings(
  callback: (settings: RitualDataSettings) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "portfolio/ritual/dataSettings"),
    (snapshot) => {
      const value = snapshot.val() as (Partial<RitualDataSettings> & { allowOneEntryPerTurn?: boolean }) | null;
      const turnOptions = Array.isArray(value?.turnOptions) ? value.turnOptions : [];
      callback({
        turnOptions,
        singleEntryTurnOptions: Array.isArray(value?.singleEntryTurnOptions)
          ? value.singleEntryTurnOptions
          : value?.allowOneEntryPerTurn === true ? turnOptions : [],
      });
    },
    (error) => onError?.(error.message),
  );
}

export async function saveRitualDataSettings(settings: RitualDataSettings) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, "portfolio/ritual/dataSettings"), settings);
}

export function subscribeAvdDataSettings(
  callback: (settings: AvdDataSettings) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "portfolio/avd/dataSettings"),
    (snapshot) => {
      const value = snapshot.val() as Partial<AvdDataSettings> | null;
      callback({
        bookingOf:
          Array.isArray(value?.bookingOf) && value.bookingOf.length
            ? value.bookingOf
            : defaultAvdBookingOf,
        classSection:
          Array.isArray(value?.classSection) && value.classSection.length
            ? value.classSection
            : defaultAvdClassSections,
      });
    },
    (error) => onError?.(error.message),
  );
}

export async function saveAvdDataSettings(settings: AvdDataSettings) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, "portfolio/avd/dataSettings"), settings);
}

export function subscribeAccessDataSettings(
  callback: (settings: AccessDataSettings) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback(defaultAccessDataSettings);
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "portfolio/access/dataSettings"),
    (snapshot) => {
      const value = snapshot.val() as Partial<AccessDataSettings> | null;
      callback({
        firstQuarterStartMonth: Number(value?.firstQuarterStartMonth) >= 1 && Number(value?.firstQuarterStartMonth) <= 12
          ? Number(value?.firstQuarterStartMonth)
          : defaultAccessDataSettings.firstQuarterStartMonth,
        quarterlyRequiredHours: {
          q1: Number(value?.quarterlyRequiredHours?.q1 ?? defaultAccessDataSettings.quarterlyRequiredHours.q1),
          q2: Number(value?.quarterlyRequiredHours?.q2 ?? defaultAccessDataSettings.quarterlyRequiredHours.q2),
          q3: Number(value?.quarterlyRequiredHours?.q3 ?? defaultAccessDataSettings.quarterlyRequiredHours.q3),
          q4: Number(value?.quarterlyRequiredHours?.q4 ?? defaultAccessDataSettings.quarterlyRequiredHours.q4),
        },
        approachOptions: Array.isArray(value?.approachOptions) ? value.approachOptions.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : defaultAccessDataSettings.approachOptions,
        approachReasonOptions: Array.isArray(value?.approachReasonOptions) ? value.approachReasonOptions.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : defaultAccessDataSettings.approachReasonOptions,
      });
    },
    (error) => onError?.(error.message),
  );
}

export async function saveAccessDataSettings(settings: AccessDataSettings) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, "portfolio/access/dataSettings"), settings);
}

export function subscribeAccessStudentTracking(
  callback: (tracking: Record<string, AccessStudentTracking>) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback({});
    return () => {};
  }
  return onValue(ref(realtimeDb, "portfolio/access/studentTracking"), (snapshot) => {
    const value = snapshot.val() as Record<string, Partial<AccessStudentTracking>> | null;
    callback(Object.fromEntries(Object.entries(value || {}).map(([studentId, item]) => {
      const quarterReasons = Object.fromEntries((['q1', 'q2', 'q3', 'q4'] as const).map((quarter) => {
        const saved = item?.quarterReasons?.[quarter] as Partial<AccessQuarterReason> | undefined;
        return [quarter, {
          reason: typeof saved?.reason === "string" ? saved.reason : quarter === "q1" && typeof (item as Partial<AccessStudentTracking> & { reason?: unknown })?.reason === "string" ? (item as Partial<AccessStudentTracking> & { reason: string }).reason : "",
          reasonDetails: typeof saved?.reasonDetails === "string" ? saved.reasonDetails : quarter === "q1" && typeof (item as Partial<AccessStudentTracking> & { reasonDetails?: unknown })?.reasonDetails === "string" ? (item as Partial<AccessStudentTracking> & { reasonDetails: string }).reasonDetails : "",
        }];
      })) as AccessStudentTracking["quarterReasons"];
      return [studentId, {
      quarterReasons,
      approachStatus: typeof item?.approachStatus === "string" ? item.approachStatus : "",
      approachReason: typeof item?.approachReason === "string" ? item.approachReason : "",
      approachReasonDetails: typeof item?.approachReasonDetails === "string" ? item.approachReasonDetails : "",
      }];
    })));
  }, (error) => onError?.(error.message));
}

export async function saveAccessStudentTracking(studentId: string, tracking: AccessStudentTracking) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, `portfolio/access/studentTracking/${studentId}`), tracking);
}

export async function deleteHrRecord(id: string) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, `portfolio/mis/hrData/${id}`), null);
}

export async function archiveAndDeleteHrRecord(record: HrRecord, reason = "Removed from HR data import") {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await update(ref(realtimeDb), {
    [`portfolio/mis/deletedHrData/${record.id}`]: {
      ...record,
      category: normalizeHrCategories(record.category),
      deletedAt: Date.now(),
      deletedByUid: auth.currentUser.uid,
      deleteReason: reason,
    },
    [`portfolio/mis/hrData/${record.id}`]: null,
  });
}

export function subscribeDeletedHrRecords(
  callback: (items: DeletedHrRecord[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "portfolio/mis/deletedHrData"),
    (snapshot) => {
      const value = snapshot.val() as Record<
        string,
        Omit<DeletedHrRecord, "id"> & { address?: string }
      > | null;
      callback(
        Object.entries(value || {})
          .map(([id, item]) => ({
            id,
            ...item,
            category: normalizeHrCategories(item.category),
            building: item.building || item.address || "",
            flatNumber: item.flatNumber || "",
            active: item.active !== false,
          }))
          .sort((a, b) => b.deletedAt - a.deletedAt),
      );
    },
    (error) => onError?.(error.message),
  );
}

export async function restoreDeletedHrRecord(record: DeletedHrRecord) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const { id, deletedAt, deletedByUid, deleteReason, ...activeRecord } = record;
  void deletedAt;
  void deletedByUid;
  void deleteReason;
  await update(ref(realtimeDb), {
    [`portfolio/mis/hrData/${id}`]: {
      ...activeRecord,
      category: normalizeHrCategories(record.category),
    },
    [`portfolio/mis/deletedHrData/${id}`]: null,
  });
}

export async function permanentlyDeleteHrRecord(id: string) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, `portfolio/mis/deletedHrData/${id}`), null);
}

export const normalizeAdmissionIdentifier = (value?: string | null) =>
  String(value ?? "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();

type StoredAdmission = Omit<StudentAdmission, "id">;

const studentUsesParent = (student: StoredAdmission, parentId: string) =>
  student.parentId === parentId ||
  (student.parentIds || []).includes(parentId) ||
  (student.secondaryParentIds || []).includes(parentId);

const duplicateBformMessage = (student: StoredAdmission) => {
  const matchedSIRN =
    student.srinStatus === "pending"
      ? "SIRN Pending"
      : `SIRN ${student.registrationNumber}`;
  const transferLabel = student.status === "TC" ? " · Transfer Student" : "";
  return `This B-Form / Focus Number is already assigned to ${student.firstName} ${student.lastName} · ${student.recClass || "Class not assigned"} · ${matchedSIRN}${transferLabel}.`;
};

async function bformReservationError(normalizedBform: string) {
  if (!realtimeDb)
    return new Error("This B-Form / Focus Number is already assigned to another student.");
  const indexSnapshot = await get(
    ref(realtimeDb, `portfolio/mis/admissions/bformIndex/${normalizedBform}`),
  );
  const duplicateId = String(indexSnapshot.val() || "");
  if (duplicateId) {
    const duplicateSnapshot = await get(
      ref(realtimeDb, `portfolio/mis/admissions/students/${duplicateId}`),
    );
    if (duplicateSnapshot.exists())
      return new Error(duplicateBformMessage(duplicateSnapshot.val() as StoredAdmission));
  }
  return new Error(
    "This B-Form / Focus Number is already assigned to another student.",
  );
}

function queueParentSynchronization(
  changes: Record<string, unknown>,
  students: Record<string, StoredAdmission>,
  parentId: string,
  parent: Omit<ParentGuardian, "id">,
  excludeStudentId = "",
) {
  const primaryFields = {
    parentPhotoUrl: parent.photoUrl,
    parentFullName: parent.fullName,
    parentRelationship: parent.relationship,
    parentNic: parent.nic,
    parentPrimaryMobile: parent.primaryMobile,
    parentAlternateMobile: parent.alternateMobile,
    parentEmail: parent.email,
    parentReligiousQualification: parent.religiousQualification,
    parentSecularQualification: parent.secularQualification,
    parentOccupation: parent.occupation,
    building: parent.building,
    flatNumber: parent.flatNumber,
    block: parent.block,
    country: parent.country,
    city: parent.city,
    emergencyName: parent.emergencyName,
    emergencyNumber: parent.emergencyNumber,
    emergencyRelationship: parent.emergencyRelationship,
  };
  const secondaryFields = {
    secondaryParentFullName: parent.fullName,
    secondaryParentRelationship: parent.relationship,
    secondaryParentNic: parent.nic,
    secondaryParentPrimaryMobile: parent.primaryMobile,
    secondaryParentAlternateMobile: parent.alternateMobile,
    secondaryParentEmail: parent.email,
    secondaryParentReligiousQualification: parent.religiousQualification,
    secondaryParentSecularQualification: parent.secularQualification,
    secondaryParentOccupation: parent.occupation,
  };

  Object.entries(students).forEach(([id, student]) => {
    if (id === excludeStudentId || !studentUsesParent(student, parentId)) return;
    const fields = student.parentId === parentId ? primaryFields : secondaryFields;
    Object.entries(fields).forEach(([key, value]) => {
      changes[`portfolio/mis/admissions/students/${id}/${key}`] = value;
    });
    changes[`portfolio/mis/admissions/students/${id}/updatedAt`] = Date.now();
  });
}

async function assertUniqueStudentBform(bform: string, excludeStudentId = "") {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  const normalizedBform = normalizeAdmissionIdentifier(bform);
  if (!normalizedBform) return;
  const snapshot = await get(ref(realtimeDb, "portfolio/mis/admissions/students"));
  const records = (snapshot.val() || {}) as Record<
    string,
    Omit<StudentAdmission, "id">
  >;
  const duplicate = Object.entries(records).find(
    ([id, student]) =>
      id !== excludeStudentId &&
      (student.normalizedBform ||
        normalizeAdmissionIdentifier(student.bform || "")) === normalizedBform,
  );
  if (duplicate) {
    throw new Error(duplicateBformMessage(duplicate[1]));
  }
}

const duplicateSrinMessage = (student: StoredAdmission) => {
  const transferLabel = student.status === "TC" ? " · Transfer Student" : "";
  return `This SIRN is already assigned to ${student.firstName || "Unnamed"} ${student.lastName || "student"} · ${student.recClass || "Class not assigned"}${transferLabel}. Please check and enter the correct SIRN.`;
};

async function assertUniqueStudentSrin(
  registrationNumber: string,
  excludeStudentId = "",
) {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  const normalizedSrin = normalizeAdmissionIdentifier(registrationNumber);
  if (!normalizedSrin) return;
  const snapshot = await get(ref(realtimeDb, "portfolio/mis/admissions/students"));
  const records = (snapshot.val() || {}) as Record<string, StoredAdmission>;
  const duplicate = Object.entries(records).find(
    ([id, student]) =>
      id !== excludeStudentId &&
      (student.normalizedSrin ||
        normalizeAdmissionIdentifier(student.registrationNumber || "")) ===
        normalizedSrin,
  );
  if (duplicate) throw new Error(duplicateSrinMessage(duplicate[1]));
}

async function clearStaleSrinIndex(normalizedSrin: string) {
  if (!realtimeDb || !normalizedSrin) return false;
  const indexRef = ref(realtimeDb, `portfolio/mis/admissions/srinIndex/${normalizedSrin}`);
  const indexSnapshot = await get(indexRef);
  const indexedStudentId = String(indexSnapshot.val() || "");
  if (!indexedStudentId) return false;
  const studentSnapshot = await get(
    ref(realtimeDb, `portfolio/mis/admissions/students/${indexedStudentId}`),
  );
  if (studentSnapshot.exists()) return false;
  await runTransaction(
    indexRef,
    (current) => (String(current || "") === indexedStudentId ? null : current),
    { applyLocally: false },
  );
  return true;
}

export function subscribeLibraryStudents(
  callback: (items: StudentAdmission[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "studentBorrowerDirectory"),
    (snapshot) => {
      const value = snapshot.val() as Record<string, Partial<StudentAdmission>> | null;
      callback(Object.entries(value || {}).map(([id, item]) => ({
        id,
        firstName: item.firstName || "", middleName: item.middleName || "", lastName: item.lastName || "",
        recClass: item.recClass || "", schoolClass: item.schoolClass || "", status: item.status || "Active",
        profilePhotoUrl: item.profilePhotoUrl || "", registrationNumber: item.registrationNumber || "",
        admissionDate: item.admissionDate || "",
      } as StudentAdmission)));
    },
    (error) => onError?.(error.message),
  );
}

async function syncStudentBorrowerDirectory(students: Record<string, Omit<StudentAdmission, "id">>) {
  if (!realtimeDb || !(await mayWriteMisDirectories())) return;
  const directory = Object.fromEntries(Object.entries(students).map(([id, student]) => [id, {
    firstName: student.firstName || "",
    middleName: student.middleName || "",
    lastName: student.lastName || "",
    recClass: student.recClass || "",
    schoolClass: student.schoolClass || "",
    status: student.status || "Active",
    profilePhotoUrl: student.profilePhotoUrl || "",
    registrationNumber: student.registrationNumber || "",
    admissionDate: student.admissionDate || "",
  }]));
  const path = ref(realtimeDb, "studentBorrowerDirectory");
  const current = (await get(path)).val() || {};
  if (JSON.stringify(current) !== JSON.stringify(directory)) await set(path, directory);
}

export function subscribeAdmissionData(
  callback: (data: {
    students: StudentAdmission[];
    parents: ParentGuardian[];
    drafts: AdmissionDraft[];
    settings: MisDataSettings;
  }) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "portfolio/mis/admissions"),
    (snapshot) => {
      const value = (snapshot.val() || {}) as {
        students?: Record<string, Omit<StudentAdmission, "id">>;
        parents?: Record<string, Omit<ParentGuardian, "id">>;
        drafts?: Record<string, Omit<AdmissionDraft, "id">>;
        dataSettings?: MisDataSettings;
      };
      void syncStudentBorrowerDirectory(value.students || {}).catch(() => {});
      const configuredAgeCriteria = value.dataSettings?.ageCriteria;
      const ageCriteria = (configuredAgeCriteria || defaultAdmissionAgeCriteria)
        .map((item) =>
          /^HRE-[1I]$/i.test(item.className.trim())
            ? { ...item, className: "HRE-I" }
            : item,
        )
        .filter(
          (item, index, items) =>
            items.findIndex((candidate) => candidate.className === item.className) === index,
        );
      const defaultHreOne = defaultAdmissionAgeCriteria.find(
        (item) => item.className === "HRE-I",
      );
      if (defaultHreOne && !ageCriteria.some((item) => item.className === "HRE-I")) {
        const hreTwoIndex = ageCriteria.findIndex(
          (item) => item.className === "HRE-II",
        );
        ageCriteria.splice(
          hreTwoIndex === -1 ? ageCriteria.length : hreTwoIndex,
          0,
          defaultHreOne,
        );
      }
      const parents = Object.entries(value.parents || {}).map(([id, item]) => ({
        id,
        ...item,
      }));
      const parentsById = new Map(parents.map((parent) => [parent.id, parent]));
      const students = Object.entries(value.students || {}).map(([id, item]) => {
        const primaryParent = parentsById.get(item.parentId);
        const secondaryParentId = (item.secondaryParentIds || []).find(
          (parentId) => parentId !== item.parentId && parentsById.has(parentId),
        );
        const secondaryParent = secondaryParentId
          ? parentsById.get(secondaryParentId)
          : undefined;
        return {
          ...item,
          ...(primaryParent
            ? {
                parentPhotoUrl: primaryParent.photoUrl,
                parentFullName: primaryParent.fullName,
                parentRelationship: primaryParent.relationship,
                parentNic: primaryParent.nic,
                parentPrimaryMobile: primaryParent.primaryMobile,
                parentAlternateMobile: primaryParent.alternateMobile,
                parentEmail: primaryParent.email,
                parentReligiousQualification:
                  primaryParent.religiousQualification,
                parentSecularQualification: primaryParent.secularQualification,
                parentOccupation: primaryParent.occupation,
                building: primaryParent.building,
                flatNumber: primaryParent.flatNumber,
                block: primaryParent.block,
                country: primaryParent.country,
                city: primaryParent.city,
                emergencyName: primaryParent.emergencyName,
                emergencyNumber: primaryParent.emergencyNumber,
                emergencyRelationship: primaryParent.emergencyRelationship,
              }
            : {}),
          ...(secondaryParent
            ? {
                secondaryParentFullName: secondaryParent.fullName,
                secondaryParentRelationship: secondaryParent.relationship,
                secondaryParentNic: secondaryParent.nic,
                secondaryParentPrimaryMobile: secondaryParent.primaryMobile,
                secondaryParentAlternateMobile: secondaryParent.alternateMobile,
                secondaryParentEmail: secondaryParent.email,
                secondaryParentReligiousQualification:
                  secondaryParent.religiousQualification,
                secondaryParentSecularQualification:
                  secondaryParent.secularQualification,
                secondaryParentOccupation: secondaryParent.occupation,
              }
            : {}),
          id,
          normalizedBform:
            item.normalizedBform ||
            normalizeAdmissionIdentifier(item.bform || ""),
          parentIds: Array.from(
            new Set(
              [
                item.parentId,
                ...(item.parentIds || []),
                ...(item.secondaryParentIds || []),
              ].filter(Boolean),
            ),
          ),
          status:
            String(item.status) === "TC"
              ? "TC"
              : String(item.status) === "Pending"
                ? "Pending"
                : ["Not Active", "Inactive"].includes(String(item.status))
                  ? "Not Active"
                  : "Active",
        } satisfies StudentAdmission;
      });
      callback({
        students,
        parents,
        drafts: Object.entries(value.drafts || {})
          .map(([id, item]) => ({ id, ...item }))
          .sort((a, b) => b.updatedAt - a.updatedAt),
        settings: {
          buildings: mergeAdmissionBuildings(value.dataSettings?.buildings),
          locations: value.dataSettings?.locations || [
            { country: "Pakistan", cities: ["Karachi"] },
          ],
          ageCriteria,
          nationalities:
            value.dataSettings?.nationalities || defaultAdmissionNationalities,
          schools: value.dataSettings?.schools || [],
          schoolClasses:
            value.dataSettings?.schoolClasses || defaultSchoolClasses,
          educationBoards:
            value.dataSettings?.educationBoards || defaultEducationBoards,
          secularQualifications:
            value.dataSettings?.secularQualifications ||
            defaultSecularQualifications,
          recQualifications:
            value.dataSettings?.recQualifications || defaultRecQualifications,
          attendanceSessions:
            value.dataSettings?.attendanceSessions || defaultMisAttendanceSessions,
        },
      });
    },
    (error) => onError?.(error.message),
  );
}

export function subscribeMisAttendanceSubjects(
  callback: (subjects: MisAttendanceSessionSetting[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback(defaultMisAttendanceSessions);
    return () => {};
  }
  return onValue(ref(realtimeDb, "portfolio/mis/admissions/dataSettings/attendanceSessions"), (snapshot) => {
    const raw = snapshot.val() as unknown;
    const values: unknown[] = Array.isArray(raw) ? raw : Object.values((raw || {}) as Record<string, unknown>);
    const subjects = values.filter((item): item is MisAttendanceSessionSetting => Boolean(
      item && typeof item === "object" && "id" in item && typeof item.id === "string" &&
      "name" in item && typeof item.name === "string" && item.name.trim(),
    ));
    callback(subjects.length ? subjects : defaultMisAttendanceSessions);
  }, (error) => onError?.(error.message));
}

export async function saveMisDataSettings(settings: MisDataSettings) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, "portfolio/mis/admissions/dataSettings"), settings);
}

export type MisAttendanceStatus = "Present" | "Absent" | "Not marked";
export type MisMonthlyAttendanceEntry = {
  studentId: string;
  studentName: string;
  registrationNumber: string;
  className: string;
  month: string;
  hours: number;
  updatedAt: number;
  markedBy: string;
  source: "monthly-upload";
};
export type MisAttendanceEntry = {
  studentId: string;
  studentName?: string;
  className: string;
  status: MisAttendanceStatus;
  hour?: number;
  sessionId?: string;
  sessionName?: string;
  durationHours?: number;
  attendanceDate?: number;
  updatedAt: number;
  markedBy: string;
};

export type MisStaffAttendanceStatus = "Present" | "Absent";
export type MisStaffAttendanceEntry = {
  personId: string;
  personName: string;
  category: string;
  status: MisStaffAttendanceStatus;
  attendanceDate: number;
  updatedAt: number;
  markedBy: string;
};

export function subscribeMisStaffAttendance(
  date: string,
  callback: (entries: Record<string, MisStaffAttendanceEntry>) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback({});
    return () => {};
  }
  return onValue(
    ref(realtimeDb, `portfolio/mis/staffAttendance/${date}`),
    (snapshot) => {
      const raw = (snapshot.val() || {}) as Record<string, MisStaffAttendanceEntry>;
      callback(Object.fromEntries(Object.entries(raw).filter(([, entry]) => entry && (entry.status === "Present" || entry.status === "Absent"))));
    },
    (error) => onError?.(error.message),
  );
}

export function subscribeMisStaffAttendanceRange(
  startDate: string,
  endDate: string,
  callback: (history: Record<string, Record<string, MisStaffAttendanceEntry>>) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback({});
    return () => {};
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || startDate > endDate) {
    onError?.("Choose a valid attendance date range.");
    callback({});
    return () => {};
  }
  return onValue(
    query(ref(realtimeDb, "portfolio/mis/staffAttendance"), orderByKey(), startAt(startDate), endAt(endDate)),
    (snapshot) => {
      const raw = (snapshot.val() || {}) as Record<string, Record<string, MisStaffAttendanceEntry>>;
      callback(Object.fromEntries(Object.entries(raw).map(([date, entries]) => [
        date,
        Object.fromEntries(Object.entries(entries || {}).filter(([, entry]) => entry && (entry.status === "Present" || entry.status === "Absent"))),
      ])));
    },
    (error) => onError?.(error.message),
  );
}

export async function saveMisStaffAttendance(
  date: string,
  entries: Record<string, { personName: string; category: string; status: MisStaffAttendanceStatus } | null>,
) {
  const user = auth?.currentUser;
  if (!realtimeDb || !user) throw new Error("Firebase is not configured or you are not signed in.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Choose a valid attendance date.");
  const updatedAt = Date.now();
  const changes = Object.fromEntries(Object.entries(entries).map(([personId, entry]) => [
    personId,
    entry ? { personId, personName: entry.personName, category: entry.category, status: entry.status, attendanceDate: updatedAt, updatedAt, markedBy: user.uid } : null,
  ]));
  if (Object.keys(changes).length) await update(ref(realtimeDb, `portfolio/mis/staffAttendance/${date}`), changes);
}

export function subscribeMisAttendance(
  date: string,
  hour: number | null,
  callback: (entries: Record<string, MisAttendanceEntry>, savedSubjectByClass?: Record<string, string>) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback({});
    return () => {};
  }
  return onValue(
    ref(realtimeDb, `portfolio/mis/attendance/${date}`),
    (snapshot) => {
      const value = (snapshot.val() || {}) as Record<string, unknown>;
      const hourKey = hour === null ? "" : `hour-${hour}`;
      const hourlyEntries: Record<string, MisAttendanceEntry> = {};
      const hourGroups = hour === null
        ? Object.entries(value).filter(([key, group]) => key.startsWith("hour-") && group && typeof group === "object" && !("studentId" in group))
        : value[hourKey] && typeof value[hourKey] === "object" ? [[hourKey, value[hourKey]] as [string, unknown]] : [];
      hourGroups.forEach(([key, group]) => {
        const savedHour = Number(key.slice(5)) || 1;
        Object.entries(group as Record<string, MisAttendanceEntry>).forEach(([studentId, entry]) => {
          if (!entry || typeof entry !== "object" || !("studentId" in entry)) return;
          const normalized = { ...entry, hour: hour === null ? 1 : savedHour };
          if (hour === null && hourlyEntries[studentId] && (Number(hourlyEntries[studentId].updatedAt) || 0) > (Number(entry.updatedAt) || 0)) return;
          hourlyEntries[studentId] = normalized;
        });
      });
      const movedSubjectEntries = hour === 1
        ? Object.entries(value).filter(([key, group]) => key.startsWith("hour-") && key !== hourKey && group && typeof group === "object" && !("studentId" in group))
            .flatMap(([, group]) => Object.entries(group as Record<string, MisAttendanceEntry>))
            .filter(([, entry]) => entry && !entry.sessionId && Boolean(entry.sessionName))
            .map(([studentId, entry]) => [studentId, { ...entry, hour: 1, sessionId: entry.sessionName?.toLowerCase().includes("curriculum") ? "2" : "1" }] as const)
        : [];
      const legacyEntries = (hour === 1 || hour === null)
        ? Object.fromEntries(Object.entries(value).filter(([, entry]) => entry && typeof entry === "object" && "studentId" in entry)) as Record<string, MisAttendanceEntry>
        : {};
      const subjectByClass: Record<string, { sessionId: string; updatedAt: number }> = {};
      Object.entries(value).forEach(([key, group]) => {
        if (!group || typeof group !== "object") return;
        const entryHour = key.startsWith("hour-") ? Number(key.slice(5)) : "studentId" in group ? 1 : 0;
        if (!entryHour) return;
        const records = "studentId" in group ? [group as MisAttendanceEntry] : Object.values(group as Record<string, MisAttendanceEntry>);
        records.forEach((entry) => {
          if (!entry || (entry.status !== "Present" && entry.status !== "Absent")) return;
          const updatedAt = Number(entry.updatedAt) || 0;
          const className = entry.className || "Unassigned";
          const sessionId = entry.sessionId || (entry.sessionName ? (entry.sessionName.toLowerCase().includes("curriculum") ? "2" : "1") : "1");
          if (!subjectByClass[className] || updatedAt > subjectByClass[className].updatedAt) subjectByClass[className] = { sessionId, updatedAt };
        });
      });
      const mergedEntries: Record<string, MisAttendanceEntry> = { ...legacyEntries, ...Object.fromEntries(movedSubjectEntries), ...hourlyEntries };
      if (hour === null) {
        Object.values(legacyEntries).forEach((entry) => {
          const current = mergedEntries[entry.studentId];
          if (!current || (Number(entry.updatedAt) || 0) > (Number(current.updatedAt) || 0)) mergedEntries[entry.studentId] = { ...entry, hour: 1 };
        });
      }
      callback(mergedEntries, Object.fromEntries(Object.entries(subjectByClass).map(([className, entry]) => [className, entry.sessionId])));
    },
    (error) => onError?.(error.message),
  );
}

function normalizeMisAttendanceHistory(rawValue: unknown): Record<string, Record<string, MisAttendanceEntry>> {
  const raw = (rawValue || {}) as Record<string, Record<string, unknown>>;
  return Object.fromEntries(Object.entries(raw).map(([date, value]) => {
        const entries: Record<string, MisAttendanceEntry> = {};
        const legacyEntries: MisAttendanceEntry[] = [];
        Object.entries(value || {}).forEach(([key, child]) => {
          if (!child || typeof child !== "object") return;
          if (key.startsWith("hour-") && !("studentId" in child)) {
            const hour = Number(key.slice(5));
            Object.entries(child as Record<string, MisAttendanceEntry>).forEach(([studentId, entry]) => {
              if (entry && typeof entry === "object" && "studentId" in entry) {
                const legacySessionHour = !entry.sessionId && Boolean(entry.sessionName);
                entries[`${legacySessionHour ? "hour-1" : key}-${studentId}`] = { ...entry, hour: legacySessionHour ? 1 : hour, sessionId: entry.sessionId || (legacySessionHour ? (entry.sessionName?.toLowerCase().includes("curriculum") ? "2" : "1") : undefined) };
              }
            });
          } else if ("studentId" in child) {
            const entry = child as MisAttendanceEntry;
            legacyEntries.push(entry);
          }
        });
        legacyEntries.forEach((entry) => {
          const key = `hour-${entry.hour || 1}-${entry.studentId}`;
          if (!entries[key]) entries[key] = { ...entry, hour: entry.hour || 1 };
        });
        return [date, entries];
  }));
}

export function subscribeMisAttendanceHistory(
  callback: (history: Record<string, Record<string, MisAttendanceEntry>>) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback({});
    return () => {};
  }
  return onValue(ref(realtimeDb, "portfolio/mis/attendance"), (snapshot) => {
    callback(normalizeMisAttendanceHistory(snapshot.val()));
  }, (error) => onError?.(error.message));
}

export async function getLatestMisAttendanceDate(endDate: string): Promise<string | null> {
  if (!realtimeDb) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) throw new Error("Choose a valid attendance date.");
  const latestAttendance = query(
    ref(realtimeDb, "portfolio/mis/attendance"),
    orderByKey(),
    endAt(endDate),
    limitToLast(1),
  );
  const snapshot = await get(latestAttendance);
  if (!snapshot.exists()) return null;
  return Object.keys(snapshot.val() as Record<string, unknown>)[0] || null;
}

export function subscribeMisAttendanceHistoryRange(
  startDate: string,
  endDate: string,
  callback: (history: Record<string, Record<string, MisAttendanceEntry>>) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback({});
    return () => {};
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || startDate > endDate) {
    onError?.("Choose a valid attendance date range.");
    callback({});
    return () => {};
  }
  const attendanceQuery = query(
    ref(realtimeDb, "portfolio/mis/attendance"),
    orderByKey(),
    startAt(startDate),
    endAt(endDate),
  );
  return onValue(attendanceQuery, (snapshot) => {
    callback(normalizeMisAttendanceHistory(snapshot.val()));
  }, (error) => onError?.(error.message));
}

export function subscribeMisMonthlyAttendanceRange(
  startMonth: string,
  endMonth: string,
  callback: (history: Record<string, Record<string, MisMonthlyAttendanceEntry>>) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback({});
    return () => {};
  }
  const monthKey = /^\d{4}-\d{2}$/;
  if (!monthKey.test(startMonth) || !monthKey.test(endMonth) || startMonth > endMonth) {
    onError?.("Choose a valid attendance month range.");
    callback({});
    return () => {};
  }
  const attendanceQuery = query(
    ref(realtimeDb, "portfolio/mis/monthlyAttendance"),
    orderByKey(),
    startAt(startMonth),
    endAt(endMonth),
  );
  return onValue(attendanceQuery, (snapshot) => {
    const raw = (snapshot.val() || {}) as Record<string, Record<string, unknown>>;
    callback(Object.fromEntries(Object.entries(raw).map(([month, value]) => [
      month,
      ((value?.students && typeof value.students === "object" ? value.students : value) || {}) as Record<string, MisMonthlyAttendanceEntry>,
    ])));
  }, (error) => onError?.(error.message));
}

export async function replaceMisMonthlyAttendance(
  month: string,
  entries: MisMonthlyAttendanceEntry[],
) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("Choose a valid attendance month.");
  const records = Object.fromEntries(entries.map((entry) => [entry.studentId, { ...entry, month, updatedAt: Date.now() }]));
  await set(ref(realtimeDb, `portfolio/mis/monthlyAttendance/${month}`), {
    importedAt: Date.now(),
    importedBy: auth.currentUser.email || auth.currentUser.uid || "",
    students: records,
  });
}

export async function updateMisMonthlyAttendanceHours(month: string, studentId: string, hours: number) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("Choose a valid attendance month.");
  if (!studentId.trim() || !Number.isFinite(hours) || hours < 0) throw new Error("Enter a valid non-negative hours amount.");
  await update(ref(realtimeDb, `portfolio/mis/monthlyAttendance/${month}/students/${studentId}`), {
    hours,
    updatedAt: Date.now(),
    markedBy: auth.currentUser.email || auth.currentUser.uid || "",
  });
}

export async function saveMisAttendance(
  date: string,
  hour: number,
  entries: MisAttendanceEntry[],
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date))
    throw new Error("Choose a valid attendance date.");
  if (date > pakistanToday())
    throw new Error("Attendance cannot be marked for a future date.");
  const [year, month, day] = date.split("-").map(Number);
  // Store the start of that day in Pakistan Standard Time (UTC+05:00).
  const attendanceDate = Date.UTC(year, month - 1, day) - 5 * 60 * 60 * 1000;
  const changes = Object.fromEntries(
    entries.map((entry) => [entry.studentId, { ...entry, hour, attendanceDate, updatedAt: Date.now() }]),
  );
  if (Object.keys(changes).length) {
    await update(ref(realtimeDb, `portfolio/mis/attendance/${date}/hour-${hour}`), changes);
  }
}

export async function updateMisAttendanceSubject(
  date: string,
  className: string,
  session: { id: string; name: string; durationHours: number },
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Sign in before updating the attendance subject.");
  const attendanceRef = ref(realtimeDb, `portfolio/mis/attendance/${date}`);
  const snapshot = await get(attendanceRef);
  const value = (snapshot.val() || {}) as Record<string, unknown>;
  const changes: Record<string, string | number> = {};
  Object.entries(value).forEach(([key, group]) => {
    if (!group || typeof group !== "object") return;
    if (key.startsWith("hour-") && !("studentId" in group)) {
      Object.entries(group as Record<string, MisAttendanceEntry>).forEach(([studentId, entry]) => {
        if (!entry || entry.className !== className || (entry.status !== "Present" && entry.status !== "Absent")) return;
        changes[`${key}/${studentId}/sessionId`] = session.id;
        changes[`${key}/${studentId}/sessionName`] = session.name;
        changes[`${key}/${studentId}/durationHours`] = session.durationHours;
      });
    } else if ("studentId" in group) {
      const entry = group as MisAttendanceEntry;
      if (entry.className !== className || (entry.status !== "Present" && entry.status !== "Absent")) return;
      changes[`${key}/sessionId`] = session.id;
      changes[`${key}/sessionName`] = session.name;
      changes[`${key}/durationHours`] = session.durationHours;
    }
  });
  if (Object.keys(changes).length) await update(attendanceRef, changes);
  return Object.keys(changes).length / 3;
}

export function subscribeLeadDataSettings(
  callback: (settings: LeadDataSettings) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback(defaultLeadDataSettings);
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "leadDataSettings"),
    (snapshot) => {
      const value = snapshot.val() as Partial<LeadDataSettings> | null;
      if (!value) {
        callback(defaultLeadDataSettings);
        return;
      }
      callback({
        recClasses: Array.isArray(value.recClasses)
          ? value.recClasses.map((item) => item.replace(/^Class\s+/i, ""))
          : [],
        schoolClasses: Array.isArray(value.schoolClasses) ? value.schoolClasses : [],
        recQualifications: Array.isArray(value.recQualifications) ? value.recQualifications : [],
        secularQualifications: Array.isArray(value.secularQualifications) ? value.secularQualifications : [],
        studentClassAgeCriteria: Array.isArray(value.studentClassAgeCriteria) ? value.studentClassAgeCriteria : [],
        portfolio: Array.isArray(value.portfolio) ? value.portfolio : [],
      });
    },
    (error) => onError?.(error.message),
  );
}

export async function saveLeadDataSettings(settings: LeadDataSettings) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, "leadDataSettings"), settings);
}

export function subscribeAcademicClassSections(
  callback: (sections: AcademicClassSection[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    callback(defaultAcademicClassSections);
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "academicClassSections"),
    (snapshot) => {
      const raw = snapshot.val() as unknown;
      const items = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw) : [];
      const sections = items.filter((item): item is AcademicClassSection => Boolean(
        item && typeof item === "object" && typeof item.id === "string" && typeof item.name === "string" &&
        Array.isArray(item.classIds) && item.classIds.every((classId: unknown) => typeof classId === "string"),
      ));
      callback(sections.length ? sections : defaultAcademicClassSections);
    },
    (error) => onError?.(error.message),
  );
}

export async function saveAcademicClassSections(sections: AcademicClassSection[]) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const normalized = sections
    .map((section) => ({
      id: section.id.trim(),
      name: section.name.trim(),
      classIds: [...new Set(section.classIds.filter(Boolean))],
    }))
    .filter((section) => section.id && section.name);
  await set(ref(realtimeDb, "academicClassSections"), normalized.length ? normalized : null);
}

export function subscribeAcademicTimetables(
  callback: (timetables: Record<string, AcademicClassTimetable>) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(ref(realtimeDb, "academicTimetables"), (snapshot) => {
    const raw = snapshot.val() as Record<string, Omit<AcademicClassTimetable, "classId">> | null;
    callback(Object.fromEntries(Object.entries(raw || {}).map(([classId, item]) => [classId, { ...item, classId }])));
  }, (error) => onError?.(error.message));
}

export async function saveAcademicTimetables(data: { days: string[]; classes: { classId: string; className: string; slots: Record<string, { subjectId: string; subjectName: string }> }[] }) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const updatedByUid = auth.currentUser.uid;
  const updatedAt = Date.now();
  const updates = Object.fromEntries(data.classes.map((item) => [`academicTimetables/${item.classId}`, {
    className: item.className.trim(),
    days: data.days,
    slots: item.slots,
    updatedAt,
    updatedByUid,
  }]));
  await update(ref(realtimeDb), updates);
}

export async function findAdmissionParentByNic(nic: string) {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  const normalizedNic = normalizeAdmissionIdentifier(nic);
  if (!normalizedNic) return null;
  const snapshot = await get(
    ref(realtimeDb, "portfolio/mis/admissions/parents"),
  );
  const parents = (snapshot.val() || {}) as Record<
    string,
    Omit<ParentGuardian, "id">
  >;
  const match = Object.entries(parents).find(
    ([, parent]) =>
      parent.normalizedNic === normalizedNic ||
      normalizeAdmissionIdentifier(parent.nic || "") === normalizedNic,
  );
  return match
    ? ({ id: match[0], ...match[1] } satisfies ParentGuardian)
    : null;
}

export async function saveAdmissionDraft(data: AdmissionFormData, id?: string) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const draftRef = id
    ? ref(realtimeDb, `portfolio/mis/admissions/drafts/${id}`)
    : push(ref(realtimeDb, "portfolio/mis/admissions/drafts"));
  const draftId = id || draftRef.key;
  if (!draftId) throw new Error("Firebase did not return a draft ID.");
  const existing = id ? await get(draftRef) : null;
  await set(draftRef, {
    data,
    createdAt: existing?.val()?.createdAt || Date.now(),
    updatedAt: Date.now(),
    createdByUid: auth.currentUser.uid,
  });
  return draftId;
}

export async function deleteAdmissionDraft(id: string) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const draftRef = ref(realtimeDb, `portfolio/mis/admissions/drafts/${id}`);
  const snapshot = await get(draftRef);
  const draft = snapshot.val() as AdmissionDraft | null;
  const urls = [
    draft?.data?.profilePhotoUrl,
    draft?.data?.parentPhotoUrl,
    ...(draft?.data?.documents || []).map((document) => document.url),
  ].filter((url): url is string => Boolean(url));

  // Remove Storage files first; missing files are safely ignored by the helper.
  await Promise.allSettled(urls.map((url) => deleteFirebaseUpload(url)));
  await set(draftRef, null);
}

export async function submitAdmission(
  data: AdmissionFormData,
  draftId?: string,
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await assertUniqueStudentBform(data.bformPending ? "" : data.bform);
  await assertUniqueStudentSrin(
    data.srinPending ? "" : data.registrationNumber,
  );
  const studentId = push(
    ref(realtimeDb, "portfolio/mis/admissions/students"),
  ).key;
  if (!studentId) throw new Error("Firebase did not return a student ID.");
  const normalizedSrin = data.srinPending
    ? ""
    : normalizeAdmissionIdentifier(data.registrationNumber);
  const normalizedBform = data.bformPending
    ? ""
    : normalizeAdmissionIdentifier(data.bform);
  let reservedSrin = false;
  let reservedBform = false;
  const hasPrimaryParentDetails = [
    data.parentFullName, data.parentNic, data.parentPrimaryMobile,
    data.parentAlternateMobile, data.parentEmail, data.parentOccupation,
  ].some((value) => String(value || "").trim());
  const normalizedNic = data.parentNicPending
    ? ""
    : normalizeAdmissionIdentifier(data.parentNic);
  const existingParent = data.parentNicPending || !data.parentNic.trim()
    ? null
    : await findAdmissionParentByNic(data.parentNic);
  const parentId = data.parentInformationUnavailable && !hasPrimaryParentDetails
    ? ""
    : existingParent?.id || (data.parentNicPending || !normalizedNic ? `parent_${studentId}` : `nic_${normalizedNic}`);
  const now = Date.now();
  const parent: Omit<ParentGuardian, "id"> = {
    photoUrl: data.parentPhotoUrl,
    normalizedNic,
    fullName: data.parentFullName,
    relationship: data.parentRelationship,
    nic: data.parentNic,
    primaryMobile: data.parentPrimaryMobile,
    alternateMobile: data.parentAlternateMobile,
    email: data.parentEmail,
    religiousQualification: data.parentReligiousQualification,
    secularQualification: data.parentSecularQualification,
    occupation: data.parentOccupation,
    building: data.building,
    flatNumber: data.flatNumber,
    block: data.block,
    country: data.country,
    city: data.city,
    emergencyName: data.emergencyName,
    emergencyNumber: data.emergencyNumber,
    emergencyRelationship: data.emergencyRelationship,
    createdAt: existingParent?.createdAt || now,
    updatedAt: now,
  };
  const parentIds = Array.from(new Set([parentId, ...data.secondaryParentIds].filter(Boolean)));
  const hasSecondParentDetails = [
    data.secondaryParentFullName, data.secondaryParentNic,
    data.secondaryParentPrimaryMobile, data.secondaryParentEmail,
    data.secondaryParentOccupation,
  ].some((value) => String(value || "").trim());
  const hasSecondParent = hasSecondParentDetails;
  const secondaryNormalizedNic = normalizeAdmissionIdentifier(
    data.secondaryParentNic,
  );
  const existingSecondaryParent = hasSecondParent && data.secondaryParentNic.trim()
    ? await findAdmissionParentByNic(data.secondaryParentNic)
    : null;
  const secondaryParentId = hasSecondParent
    ? existingSecondaryParent?.id || (secondaryNormalizedNic ? `nic_${secondaryNormalizedNic}` : `parent_${studentId}_secondary`)
    : "";
  const secondaryParent: Omit<ParentGuardian, "id"> | null = hasSecondParent
    ? {
        photoUrl: existingSecondaryParent?.photoUrl || "",
        normalizedNic: secondaryNormalizedNic,
        fullName: data.secondaryParentFullName,
        relationship: data.secondaryParentRelationship,
        nic: data.secondaryParentNic,
        primaryMobile: data.secondaryParentPrimaryMobile,
        alternateMobile: data.secondaryParentAlternateMobile,
        email: data.secondaryParentEmail,
        religiousQualification: data.secondaryParentReligiousQualification,
        secularQualification: data.secondaryParentSecularQualification,
        occupation: data.secondaryParentOccupation,
        building: data.building,
        flatNumber: data.flatNumber,
        block: "",
        country: data.country,
        city: data.city,
        emergencyName: data.emergencyName,
        emergencyNumber: data.emergencyNumber,
        emergencyRelationship: data.emergencyRelationship,
        createdAt: existingSecondaryParent?.createdAt || now,
        updatedAt: now,
      }
    : null;
  if (secondaryParentId && !parentIds.includes(secondaryParentId))
    parentIds.push(secondaryParentId);
  const student: Omit<StudentAdmission, "id"> = {
    ...data,
    registrationNumber: data.srinPending ? "" : data.registrationNumber.trim(),
    normalizedBform,
    normalizedSrin,
    srinStatus: data.srinPending ? "pending" : "assigned",
    parentId,
    parentIds,
    status: "Pending",
    createdAt: now,
    updatedAt: now,
    createdByUid: auth.currentUser.uid,
  };
  try {
    if (normalizedBform) {
      const reservation = await runTransaction(
        ref(
          realtimeDb,
          `portfolio/mis/admissions/bformIndex/${normalizedBform}`,
        ),
        (current) => (current ? undefined : studentId),
        { applyLocally: false },
      );
      if (!reservation.committed)
        throw await bformReservationError(normalizedBform);
      reservedBform = true;
    }
    if (normalizedSrin) {
      let reservation = await runTransaction(
        ref(realtimeDb, `portfolio/mis/admissions/srinIndex/${normalizedSrin}`),
        (current) => (current ? undefined : studentId),
        { applyLocally: false },
      );
      if (!reservation.committed && (await clearStaleSrinIndex(normalizedSrin))) {
        reservation = await runTransaction(
          ref(realtimeDb, `portfolio/mis/admissions/srinIndex/${normalizedSrin}`),
          (current) => (current ? undefined : studentId),
          { applyLocally: false },
        );
      }
      if (!reservation.committed) {
        throw new Error(
          "This SIRN is already assigned to another student. Please check and enter the correct SIRN.",
        );
      }
      reservedSrin = true;
    }
    const studentsSnapshot = await get(
      ref(realtimeDb, "portfolio/mis/admissions/students"),
    );
    const existingStudents = (studentsSnapshot.val() || {}) as Record<
      string,
      StoredAdmission
    >;
    const changes: Record<string, unknown> = {
      [`portfolio/mis/admissions/students/${studentId}`]: student,
    };
    if (parentId) {
      changes[`portfolio/mis/admissions/parents/${parentId}`] = parent;
      queueParentSynchronization(changes, existingStudents, parentId, parent);
    }
    if (secondaryParent && secondaryParentId)
      changes[`portfolio/mis/admissions/parents/${secondaryParentId}`] =
        secondaryParent;
    if (secondaryParent && secondaryParentId)
      queueParentSynchronization(
        changes,
        existingStudents,
        secondaryParentId,
        secondaryParent,
      );
    if (draftId) changes[`portfolio/mis/admissions/drafts/${draftId}`] = null;
    await update(ref(realtimeDb), changes);
    return studentId;
  } catch (error) {
    if (reservedBform) {
      await runTransaction(
        ref(
          realtimeDb,
          `portfolio/mis/admissions/bformIndex/${normalizedBform}`,
        ),
        (current) => (current === studentId ? null : current),
      ).catch(() => {});
    }
    if (reservedSrin) {
      await runTransaction(
        ref(realtimeDb, `portfolio/mis/admissions/srinIndex/${normalizedSrin}`),
        (current) => (current === studentId ? null : current),
      ).catch(() => {});
    }
    throw error;
  }
}

export async function updateStudentAdmission(
  studentId: string,
  data: AdmissionFormData,
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");

  const studentRef = ref(
    realtimeDb,
    `portfolio/mis/admissions/students/${studentId}`,
  );
  const existingSnapshot = await get(studentRef);
  if (!existingSnapshot.exists())
    throw new Error("This student record no longer exists.");
  await assertUniqueStudentBform(
    data.bformPending ? "" : data.bform,
    studentId,
  );
  await assertUniqueStudentSrin(
    data.srinPending ? "" : data.registrationNumber,
    studentId,
  );

  const existingStudent = existingSnapshot.val() as Omit<
    StudentAdmission,
    "id"
  >;
  const oldNormalizedBform =
    existingStudent.normalizedBform ||
    normalizeAdmissionIdentifier(existingStudent.bform || "");
  const normalizedBform = data.bformPending
    ? ""
    : normalizeAdmissionIdentifier(data.bform);
  const oldNormalizedSrin = existingStudent.normalizedSrin || "";
  const normalizedSrin = data.srinPending
    ? ""
    : normalizeAdmissionIdentifier(data.registrationNumber);
  let reservedNewBform = false;
  let reservedNewSrin = false;

  const now = Date.now();
  const hasPrimaryParentDetails = [
    data.parentFullName, data.parentNic, data.parentPrimaryMobile,
    data.parentAlternateMobile, data.parentEmail, data.parentOccupation,
  ].some((value) => String(value || "").trim());
  const normalizedNic = data.parentNicPending
    ? ""
    : normalizeAdmissionIdentifier(data.parentNic);
  const existingParent = data.parentNicPending || !data.parentNic.trim()
    ? null
    : await findAdmissionParentByNic(data.parentNic);
  const parentId = data.parentInformationUnavailable && !hasPrimaryParentDetails
    ? ""
    : existingParent?.id || (data.parentNicPending || !normalizedNic ? `parent_${studentId}` : `nic_${normalizedNic}`);
  const parent: Omit<ParentGuardian, "id"> = {
    photoUrl: data.parentPhotoUrl,
    normalizedNic,
    fullName: data.parentFullName,
    relationship: data.parentRelationship,
    nic: data.parentNic,
    primaryMobile: data.parentPrimaryMobile,
    alternateMobile: data.parentAlternateMobile,
    email: data.parentEmail,
    religiousQualification: data.parentReligiousQualification,
    secularQualification: data.parentSecularQualification,
    occupation: data.parentOccupation,
    building: data.building,
    flatNumber: data.flatNumber,
    block: data.block,
    country: data.country,
    city: data.city,
    emergencyName: data.emergencyName,
    emergencyNumber: data.emergencyNumber,
    emergencyRelationship: data.emergencyRelationship,
    createdAt: existingParent?.createdAt || now,
    updatedAt: now,
  };

  const hasSecondParent = [
    data.secondaryParentFullName, data.secondaryParentNic,
    data.secondaryParentPrimaryMobile, data.secondaryParentEmail,
    data.secondaryParentOccupation,
  ].some((value) => String(value || "").trim());
  const secondaryNormalizedNic = normalizeAdmissionIdentifier(
    data.secondaryParentNic,
  );
  const existingSecondaryParent = hasSecondParent && data.secondaryParentNic.trim()
    ? await findAdmissionParentByNic(data.secondaryParentNic)
    : null;
  const secondaryParentId = hasSecondParent
    ? existingSecondaryParent?.id || (secondaryNormalizedNic ? `nic_${secondaryNormalizedNic}` : `parent_${studentId}_secondary`)
    : "";
  const secondaryParent: Omit<ParentGuardian, "id"> | null = hasSecondParent
    ? {
        photoUrl: existingSecondaryParent?.photoUrl || "",
        normalizedNic: secondaryNormalizedNic,
        fullName: data.secondaryParentFullName,
        relationship: data.secondaryParentRelationship,
        nic: data.secondaryParentNic,
        primaryMobile: data.secondaryParentPrimaryMobile,
        alternateMobile: data.secondaryParentAlternateMobile,
        email: data.secondaryParentEmail,
        religiousQualification: data.secondaryParentReligiousQualification,
        secularQualification: data.secondaryParentSecularQualification,
        occupation: data.secondaryParentOccupation,
        building: data.building,
        flatNumber: data.flatNumber,
        block: "",
        country: data.country,
        city: data.city,
        emergencyName: data.emergencyName,
        emergencyNumber: data.emergencyNumber,
        emergencyRelationship: data.emergencyRelationship,
        createdAt: existingSecondaryParent?.createdAt || now,
        updatedAt: now,
      }
    : null;
  const parentIds = Array.from(
    new Set(
      [
        parentId,
        ...data.secondaryParentIds,
        ...(secondaryParentId ? [secondaryParentId] : []),
      ].filter(Boolean),
    ),
  );
  const student: Omit<StudentAdmission, "id"> = {
    ...data,
    registrationNumber: data.srinPending ? "" : data.registrationNumber.trim(),
    normalizedBform,
    normalizedSrin,
    srinStatus: data.srinPending ? "pending" : "assigned",
    parentId,
    parentIds,
    status: existingStudent.status || "Active",
    ...(existingStudent.approvalRemarks
      ? { approvalRemarks: existingStudent.approvalRemarks }
      : {}),
    ...(existingStudent.approvedAt
      ? { approvedAt: existingStudent.approvedAt }
      : {}),
    ...(existingStudent.approvedByUid
      ? { approvedByUid: existingStudent.approvedByUid }
      : {}),
    ...(existingStudent.approvedByName
      ? { approvedByName: existingStudent.approvedByName }
      : {}),
    ...(existingStudent.approvedByPosition
      ? { approvedByPosition: existingStudent.approvedByPosition }
      : {}),
    ...(existingStudent.movedToTcAt
      ? { movedToTcAt: existingStudent.movedToTcAt }
      : {}),
    ...(existingStudent.movedToTcByUid
      ? { movedToTcByUid: existingStudent.movedToTcByUid }
      : {}),
    ...(existingStudent.movedToTcByName
      ? { movedToTcByName: existingStudent.movedToTcByName }
      : {}),
    ...(existingStudent.restoredFromTcAt
      ? { restoredFromTcAt: existingStudent.restoredFromTcAt }
      : {}),
    ...(existingStudent.restoredFromTcByUid
      ? { restoredFromTcByUid: existingStudent.restoredFromTcByUid }
      : {}),
    ...(existingStudent.restoredFromTcByName
      ? { restoredFromTcByName: existingStudent.restoredFromTcByName }
      : {}),
    ...(existingStudent.tcRestoreReason
      ? { tcRestoreReason: existingStudent.tcRestoreReason }
      : {}),
    ...(existingStudent.issuedTcNumber
      ? { issuedTcNumber: existingStudent.issuedTcNumber }
      : {}),
    ...(existingStudent.tcDestinationRec
      ? { tcDestinationRec: existingStudent.tcDestinationRec }
      : {}),
    ...(existingStudent.tcIssueReason
      ? { tcIssueReason: existingStudent.tcIssueReason }
      : {}),
    createdAt: existingStudent.createdAt || now,
    updatedAt: now,
    createdByUid: existingStudent.createdByUid || auth.currentUser.uid,
  };
  const studentsSnapshot = await get(
    ref(realtimeDb, "portfolio/mis/admissions/students"),
  );
  const allStudents = (studentsSnapshot.val() || {}) as Record<
    string,
    StoredAdmission
  >;
  const previousParentIds = Array.from(
    new Set(
      [existingStudent.parentId, ...(existingStudent.parentIds || [])].filter(
        Boolean,
      ).concat(existingStudent.secondaryParentIds || []),
    ),
  );
  const orphanParentIds = previousParentIds.filter(
    (previousParentId) =>
      !parentIds.includes(previousParentId) &&
      !Object.entries(allStudents).some(
        ([id, other]) =>
          id !== studentId && studentUsesParent(other, previousParentId),
      ),
  );

  try {
    if (normalizedBform) {
      const reservation = await runTransaction(
        ref(
          realtimeDb,
          `portfolio/mis/admissions/bformIndex/${normalizedBform}`,
        ),
        (current) =>
          !current || current === studentId ? studentId : undefined,
        { applyLocally: false },
      );
      if (!reservation.committed)
        throw await bformReservationError(normalizedBform);
      reservedNewBform = normalizedBform !== oldNormalizedBform;
    }
    if (normalizedSrin && normalizedSrin !== oldNormalizedSrin) {
      let reservation = await runTransaction(
        ref(realtimeDb, `portfolio/mis/admissions/srinIndex/${normalizedSrin}`),
        (current) =>
          !current || current === studentId ? studentId : undefined,
        { applyLocally: false },
      );
      if (!reservation.committed && (await clearStaleSrinIndex(normalizedSrin))) {
        reservation = await runTransaction(
          ref(realtimeDb, `portfolio/mis/admissions/srinIndex/${normalizedSrin}`),
          (current) =>
            !current || current === studentId ? studentId : undefined,
          { applyLocally: false },
        );
      }
      if (!reservation.committed) {
        throw new Error(
          "This SIRN is already assigned to another student. Please check and enter the correct SIRN.",
        );
      }
      reservedNewSrin = true;
    }
    const changes: Record<string, unknown> = {
      [`portfolio/mis/admissions/students/${studentId}`]: student,
    };
    if (parentId) {
      changes[`portfolio/mis/admissions/parents/${parentId}`] = parent;
      queueParentSynchronization(
        changes,
        allStudents,
        parentId,
        parent,
        studentId,
      );
    }
    if (secondaryParent && secondaryParentId)
      changes[`portfolio/mis/admissions/parents/${secondaryParentId}`] =
        secondaryParent;
    if (secondaryParent && secondaryParentId)
      queueParentSynchronization(
        changes,
        allStudents,
        secondaryParentId,
        secondaryParent,
        studentId,
      );
    orphanParentIds.forEach((orphanParentId) => {
      changes[`portfolio/mis/admissions/parents/${orphanParentId}`] = null;
    });
    if (oldNormalizedBform && oldNormalizedBform !== normalizedBform)
      changes[`portfolio/mis/admissions/bformIndex/${oldNormalizedBform}`] =
        null;
    if (normalizedBform)
      changes[`portfolio/mis/admissions/bformIndex/${normalizedBform}`] =
        studentId;
    if (oldNormalizedSrin && oldNormalizedSrin !== normalizedSrin)
      changes[`portfolio/mis/admissions/srinIndex/${oldNormalizedSrin}`] = null;
    if (normalizedSrin)
      changes[`portfolio/mis/admissions/srinIndex/${normalizedSrin}`] =
        studentId;
    await update(ref(realtimeDb), changes);
  } catch (error) {
    if (reservedNewBform) {
      await runTransaction(
        ref(
          realtimeDb,
          `portfolio/mis/admissions/bformIndex/${normalizedBform}`,
        ),
        (current) => (current === studentId ? null : current),
      ).catch(() => {});
    }
    if (reservedNewSrin) {
      await runTransaction(
        ref(realtimeDb, `portfolio/mis/admissions/srinIndex/${normalizedSrin}`),
        (current) => (current === studentId ? null : current),
      ).catch(() => {});
    }
    throw error;
  }
}

export async function updateStudentAdmissionStatus(
  studentId: string,
  status: StudentAdmission["status"],
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await update(
    ref(realtimeDb, `portfolio/mis/admissions/students/${studentId}`),
    { status, updatedAt: Date.now() },
  );
}

export async function moveStudentToTc(
  studentId: string,
  person: Person,
  details: { tcNumber: string; destinationRec: string; reason: string },
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  if (!person.lead) throw new Error("Only a Lead can move a student to TC.");
  const tcNumber = details.tcNumber.trim();
  const destinationRec = details.destinationRec.trim();
  const reason = details.reason.trim();
  if (!tcNumber || !destinationRec || !reason)
    throw new Error("TC number, destination REC, and reason are required.");
  await update(
    ref(realtimeDb, `portfolio/mis/admissions/students/${studentId}`),
    {
      status: "TC",
      issuedTcNumber: tcNumber,
      tcDestinationRec: destinationRec,
      tcIssueReason: reason,
      movedToTcAt: Date.now(),
      movedToTcByUid: auth.currentUser.uid,
      movedToTcByName: person.name,
      updatedAt: Date.now(),
    },
  );
}

export async function updateStudentTcInformation(
  studentId: string,
  person: Person,
  details: { tcNumber: string; destinationRec: string; reason: string },
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  if (!person.lead) throw new Error("Only a Lead can edit issued TC information.");
  const tcNumber = details.tcNumber.trim();
  const destinationRec = details.destinationRec.trim();
  const reason = details.reason.trim();
  if (!tcNumber || !destinationRec || !reason)
    throw new Error("TC number, destination REC, and reason are required.");
  await update(
    ref(realtimeDb, `portfolio/mis/admissions/students/${studentId}`),
    {
      issuedTcNumber: tcNumber,
      tcDestinationRec: destinationRec,
      tcIssueReason: reason,
      updatedAt: Date.now(),
    },
  );
}

export async function restoreStudentFromTc(studentId: string, person: Person, reason: string) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  if (!person.lead) throw new Error("Only a Lead can restore a TC student.");
  const cleanReason = reason.trim();
  if (!cleanReason) throw new Error("A reason is required to restore a student from TC.");
  await update(
    ref(realtimeDb, `portfolio/mis/admissions/students/${studentId}`),
    {
      status: "Active",
      restoredFromTcAt: Date.now(),
      restoredFromTcByUid: auth.currentUser.uid,
      restoredFromTcByName: person.name,
      tcRestoreReason: cleanReason,
      updatedAt: Date.now(),
    },
  );
}

export async function approveStudentAdmission(
  studentId: string,
  remarks: string,
  approver: Person,
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const position = approver.position.trim().toLowerCase().replace(/[\s-]+/g, "");
  const eligiblePosition = ["headteacher", "assistantheadteacher", "asstheadteacher"].includes(position);
  if (!approver.lead && (!eligiblePosition || !approver.accessRights?.approveAdmissions))
    throw new Error("Only a Lead or an authorised Headteacher or Assistant Headteacher can approve admissions.");
  const cleanRemarks = remarks.trim();
  if (!cleanRemarks) throw new Error("Approval remarks are required.");
  await update(
    ref(realtimeDb, `portfolio/mis/admissions/students/${studentId}`),
    {
      status: "Active",
      approvalRemarks: cleanRemarks,
      approvedAt: Date.now(),
      approvedByUid: auth.currentUser.uid,
      approvedByName: approver.name,
      approvedByPosition: approver.position,
      updatedAt: Date.now(),
    },
  );
}

export async function deleteStudentAdmission(student: StudentAdmission, actor: Person) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  if (!actor.lead) throw new Error("Only a Lead can permanently delete a TC student.");
  if (student.status !== "TC") throw new Error("Only students in the TC list can be permanently deleted.");
  const [studentsSnapshot, parentsSnapshot] = await Promise.all([
    get(ref(realtimeDb, "portfolio/mis/admissions/students")),
    get(ref(realtimeDb, "portfolio/mis/admissions/parents")),
  ]);
  const allStudents = (studentsSnapshot.val() || {}) as Record<string, Omit<StudentAdmission, "id">>;
  const allParents = (parentsSnapshot.val() || {}) as Record<string, Omit<ParentGuardian, "id">>;
  const parentIds = Array.from(
    new Set(
      [
        student.parentId,
        ...(student.parentIds || []),
        ...(student.secondaryParentIds || []),
      ].filter(Boolean),
    ),
  );
  const orphanParentIds = parentIds.filter((parentId) =>
    !Object.entries(allStudents).some(
      ([id, other]) =>
        id !== student.id &&
        (other.parentId === parentId || (other.parentIds || []).includes(parentId)),
    ),
  );
  const changes: Record<string, null> = {
    [`portfolio/mis/admissions/students/${student.id}`]: null,
  };
  const normalizedBform =
    student.normalizedBform || normalizeAdmissionIdentifier(student.bform || "");
  if (normalizedBform)
    changes[`portfolio/mis/admissions/bformIndex/${normalizedBform}`] = null;
  const normalizedSrin =
    student.normalizedSrin || normalizeAdmissionIdentifier(student.registrationNumber || "");
  if (normalizedSrin)
    changes[`portfolio/mis/admissions/srinIndex/${normalizedSrin}`] = null;
  orphanParentIds.forEach((parentId) => {
    changes[`portfolio/mis/admissions/parents/${parentId}`] = null;
  });
  await update(ref(realtimeDb), changes);
  return {
    orphanParentCount: orphanParentIds.length,
    fileUrls: Array.from(new Set([
      student.profilePhotoUrl,
      ...(student.documents || []).map((document) => document.url),
      ...orphanParentIds.map((parentId) => allParents[parentId]?.photoUrl || ""),
    ].filter(Boolean))),
  };
}

export function subscribeClassTeacherAssignments(
  callback: (assignments: Record<string, string[]>) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "classTeachers"),
    (snapshot) => {
      const value = snapshot.val() as Record<string, unknown> | null;
      const assignments = Object.fromEntries(Object.entries(value || {}).flatMap(([classId, raw]) => {
        if (typeof raw === "string") return [[classId, [raw]]];
        if (Array.isArray(raw)) return [[classId, raw.filter((teacherId): teacherId is string => typeof teacherId === "string")]];
        if (raw && typeof raw === "object") {
          return [[classId, Object.entries(raw as Record<string, unknown>)
            .filter(([, assigned]) => assigned === true)
            .map(([teacherId]) => teacherId)]];
        }
        return [];
      }));
      callback(assignments);
    },
    (error) => onError?.(error.message),
  );
}

export async function saveClassTeacherAssignment(classId: string, teacherIds: string[]) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const assignmentRef = ref(realtimeDb, `classTeachers/${classId}`);
  const assignments = [...new Set(teacherIds.map((teacherId) => teacherId.trim()).filter(Boolean))];
  if (assignments.length) await set(assignmentRef, Object.fromEntries(assignments.map((teacherId) => [teacherId, true])));
  else await remove(assignmentRef);
}

export function subscribeCurriculumProgress(
  callback: (items: CurriculumProgress[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "curriculumProgress"),
    (snapshot) => {
      const value = snapshot.val() as Record<
        string,
        Record<string, Omit<CurriculumProgress, "classId" | "row">>
      > | null;
      const items = Object.entries(value || {}).flatMap(([classId, rows]) =>
        Object.entries(rows || {}).map(([row, item]) => ({
          classId,
          row: Number(row),
          ...item,
        })),
      );
      callback(items);
    },
    (error) => onError?.(error.message),
  );
}

export async function saveCurriculumProgress(
  data: Omit<CurriculumProgress, "updatedAt" | "updatedByUid">,
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, `curriculumProgress/${data.classId}/${data.row}`), {
    theme: data.theme.trim(),
    topic: data.topic.trim(),
    date: data.date,
    progress: data.progress,
    updatedAt: Date.now(),
    updatedByUid: auth.currentUser.uid,
  });
}

export async function removeCurriculumTopic(
  data: Pick<CurriculumProgress, "classId" | "row" | "theme" | "topic">,
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, `curriculumProgress/${data.classId}/${data.row}`), {
    theme: data.theme.trim(),
    topic: data.topic.trim(),
    date: "",
    progress: "",
    deleted: true,
    updatedAt: Date.now(),
    updatedByUid: auth.currentUser.uid,
  });
}

export function subscribeSfcObservations(
  callback: (items: SfcObservation[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "observations/sfc"),
    (snapshot) => {
      const value = snapshot.val() as Record<
        string,
        Omit<SfcObservation, "id">
      > | null;
      callback(
        Object.entries(value || {})
          .map(([id, item]) => ({ id, ...item }))
          .sort(
            (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
          ),
      );
    },
    (error) => onError?.(error.message),
  );
}

export async function saveSfcObservation(
  data: Omit<SfcObservation, "id" | "createdAt" | "createdByUid">,
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const created = push(ref(realtimeDb, "observations/sfc"));
  await set(created, {
    ...data,
    createdAt: Date.now(),
    createdByUid: auth.currentUser.uid,
  });
  if (!created.key)
    throw new Error("Firebase did not return an observation ID.");
  return created.key;
}

export async function updateSfcObservation(id: string, data: Omit<SfcObservation, "id" | "createdAt" | "createdByUid">) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  await update(ref(realtimeDb, `observations/sfc/${id}`), { ...data, updatedAt: Date.now(), updatedByUid: auth.currentUser.uid });
}

export async function deleteSfcObservation(id: string) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, `observations/sfc/${id}`), null);
}

export function subscribeClassroomObservations(
  callback: (items: ClassroomObservation[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "observations/classroom"),
    (snapshot) => {
      const value = snapshot.val() as Record<
        string,
        Omit<ClassroomObservation, "id">
      > | null;
      callback(
        Object.entries(value || {})
          .map(([id, item]) => ({ id, ...item }))
          .sort(
            (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt,
          ),
      );
    },
    (error) => onError?.(error.message),
  );
}

export async function saveClassroomObservation(
  data: Omit<ClassroomObservation, "id" | "createdAt" | "createdByUid">,
) {
  if (!realtimeDb || !auth?.currentUser)
    throw new Error("Firebase is not configured or you are not signed in.");
  const created = push(ref(realtimeDb, "observations/classroom"));
  await set(created, {
    ...data,
    createdAt: Date.now(),
    createdByUid: auth.currentUser.uid,
  });
  if (!created.key)
    throw new Error("Firebase did not return an observation ID.");
  return created.key;
}

export async function updateClassroomObservation(id: string, data: Omit<ClassroomObservation, "id" | "createdAt" | "createdByUid">) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  await update(ref(realtimeDb, `observations/classroom/${id}`), { ...data, updatedAt: Date.now(), updatedByUid: auth.currentUser.uid });
}

export async function deleteClassroomObservation(id: string) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  await set(ref(realtimeDb, `observations/classroom/${id}`), null);
}

export async function updatePersonRole(
  person: Person,
  data: Pick<Person, "name" | "position" | "code" | "lead" | "accessRights">,
) {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  const position = normalizePosition(data.position);
  const changes: Record<string, unknown> = {
    [`people/${person.id}/name`]: data.name,
    [`people/${person.id}/position`]: position,
    [`people/${person.id}/code`]: data.code,
    [`people/${person.id}/lead`]: Boolean(data.lead),
    [`people/${person.id}/permission`]: null,
    [`people/${person.id}/accessRights`]: data.accessRights || {
      events: false,
      academic: false,
      portfolios: {},
    },
  };
  if (person.authUid) {
    changes[`userProfiles/${person.authUid}/permission`] = null;
    changes[`userProfiles/${person.authUid}/lead`] = Boolean(data.lead);
    changes[`userProfiles/${person.authUid}/position`] = position;
    changes[`userProfiles/${person.authUid}/accessRights`] =
      data.accessRights || { events: false, academic: false, portfolios: {} };
  }
  await update(ref(realtimeDb), changes);
}

export async function deletePersonRole(person: Person) {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  const changes: Record<string, unknown> = { [`people/${person.id}`]: null };
  if (person.authUid) changes[`userProfiles/${person.authUid}`] = null;
  const eventSnapshot = await get(ref(realtimeDb, "events"));
  const rawEvents = eventSnapshot.val() as Record<
    string,
    { people?: string[] }
  > | null;
  for (const [eventId, event] of Object.entries(rawEvents || {})) {
    if (event.people?.includes(person.id))
      changes[`events/${eventId}/people`] = event.people.filter(
        (id) => id !== person.id,
      );
  }
  await update(ref(realtimeDb), changes);
}

export async function createPersonWithAccount(
  data: Omit<Person, "id" | "authUid">,
  password: string,
) {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  const secondary = initializeApp(
    firebaseConfig,
    `create-person-${Date.now()}`,
  );
  const secondaryAuth = getAuth(secondary);
  let user:
    null | Awaited<ReturnType<typeof createUserWithEmailAndPassword>>["user"] =
    null;
  try {
    const credential = await createUserWithEmailAndPassword(
      secondaryAuth,
      data.email || "",
      password,
    );
    user = credential.user;
    const created = push(ref(realtimeDb, "people"));
    if (!created.key) throw new Error("Firebase did not return a person ID.");
    const position = normalizePosition(data.position),
      profile = { ...data, position, authUid: user.uid, createdAt: Date.now() };
    await update(ref(realtimeDb), {
      [`people/${created.key}`]: profile,
      [`userProfiles/${user.uid}`]: {
        personId: created.key,
        lead: Boolean(data.lead),
        position,
        email: data.email || "",
        accessRights: data.accessRights || {
          events: false,
          academic: false,
          portfolios: {},
        },
      },
    });
    return created.key;
  } catch (error) {
    if (user) await deleteUser(user).catch(() => {});
    throw error;
  } finally {
    await deleteApp(secondary);
  }
}

export function subscribePpepSessions(
  callback: (items: PpepSession[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(ref(realtimeDb, "portfolio/ppep/sessions"), (snapshot) => {
    const value = snapshot.val() as Record<string, Omit<PpepSession, "id">> | null;
    callback(
      Object.entries(value || {})
        .map(([id, item]) => ({ id, ...item, speakerName: item.speakerName || "", audioVideoLink: item.audioVideoLink || "", picturesLink: item.picturesLink || "", topic: item.topic || "", notes: item.notes || "", overallFeedback: item.overallFeedback || "", participants: item.participants || [] }))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt),
    );
  }, (error) => onError?.(error.message));
}

export function subscribePpepParents(
  callback: (items: PpepParent[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  let parentsValue: Record<string, Omit<ParentGuardian, "id">> = {};
  let studentsValue: Record<string, Omit<StudentAdmission, "id">> = {};
  const emit = () => {
    callback(
      Object.entries(parentsValue)
        .map(([id, item]) => {
          const children = Object.entries(studentsValue)
            .filter(([, student]) => student.status !== "TC" && studentUsesParent(student, id))
            .map(([studentId, student]) => ({
              id: studentId,
              name: [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" "),
              className: student.recClass || student.schoolClass || "",
            }));
          if (!children.length) return null;
          return {
            id,
            ...item,
            childName: children
              .map((child) => [child.name, child.className].filter(Boolean).join(" · "))
              .filter(Boolean)
              .join(" | "),
            className: children.map((child) => child.className).filter(Boolean).join(" | "),
            studentIds: children.map((child) => child.id),
          };
        })
        .filter((item): item is PpepParent => Boolean(item))
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    );
  };
  const stopParents = onValue(ref(realtimeDb, "portfolio/mis/admissions/parents"), (snapshot) => {
    parentsValue = (snapshot.val() || {}) as Record<string, Omit<ParentGuardian, "id">>;
    emit();
  }, (error) => onError?.(error.message));
  const stopStudents = onValue(ref(realtimeDb, "portfolio/mis/admissions/students"), (snapshot) => {
    studentsValue = (snapshot.val() || {}) as Record<string, Omit<StudentAdmission, "id">>;
    emit();
  }, (error) => onError?.(error.message));
  return () => { stopParents(); stopStudents(); };
}

export async function savePpepSession(
  data: Omit<PpepSession, "id" | "createdAt" | "createdByUid">,
  id?: string,
) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  const session = { ...data, createdAt: Date.now(), createdByUid: auth.currentUser.uid };
  const sessionRef = id ? ref(realtimeDb, `portfolio/ppep/sessions/${id}`) : push(ref(realtimeDb, "portfolio/ppep/sessions"));
  if (!sessionRef.key) throw new Error("Firebase did not return a session ID.");
  await set(sessionRef, session);
  return sessionRef.key;
}

export async function deletePpepSession(id: string) {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  await set(ref(realtimeDb, `portfolio/ppep/sessions/${id}`), null);
}

export function subscribeWaezSessions(
  callback: (items: WaezSession[]) => void,
  onError?: (message: string) => void,
): Unsubscribe {
  if (!realtimeDb) {
    onError?.("Firebase is not configured.");
    return () => {};
  }
  return onValue(
    ref(realtimeDb, "portfolio/waez/sessions"),
    (snapshot) => {
      const value = snapshot.val() as Record<string, Omit<WaezSession, "id"> & { students?: WaezSession["attendees"] }> | null;
      callback(Object.entries(value || {})
        .map(([id, item]) => ({ id, ...item, attendees: item.attendees || item.students || [] }))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt));
    },
    (error) => onError?.(error.message),
  );
}

export async function saveWaezSession(
  data: Omit<WaezSession, "id" | "createdAt" | "createdByUid">,
  id?: string,
) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  const sessionRef = id
    ? ref(realtimeDb, `portfolio/waez/sessions/${id}`)
    : push(ref(realtimeDb, "portfolio/waez/sessions"));
  if (!sessionRef.key) throw new Error("Firebase did not return a session ID.");
  if (id) {
    await update(sessionRef, { ...data, students: null });
  } else {
    await set(sessionRef, { ...data, createdAt: Date.now(), createdByUid: auth.currentUser.uid });
  }
  return sessionRef.key;
}

export async function deleteWaezSession(id: string) {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  await set(ref(realtimeDb, `portfolio/waez/sessions/${id}`), null);
}

export async function deleteEventWithReason(
  event: EventItem,
  reason: string,
  deletedBy: string,
) {
  if (!realtimeDb) throw new Error("Firebase is not configured.");
  if (!reason.trim()) throw new Error("A deletion reason is required.");
  await update(ref(realtimeDb), {
    [`events/${event.id}`]: null,
    [`publicEvents/${event.id}`]: null,
    [`deletedEvents/${event.id}`]: {
      ...event,
      deletionReason: reason.trim(),
      deletedBy,
      deletedAt: Date.now(),
    },
  });
}

export function subscribeLibraryBooks(callback: (items: LibraryBook[]) => void, onError?: (message: string) => void): Unsubscribe {
  if (!realtimeDb) { onError?.("Firebase is not configured."); return () => {}; }
  return onValue(ref(realtimeDb, "portfolio/library/books"), (snapshot) => {
    const value = snapshot.val() as Record<string, Omit<LibraryBook, "id">> | null;
    callback(Object.entries(value || {}).filter(([, item]) => item.deleted !== true).map(([id, item]) => ({ id, ...item, categoryId: item.categoryId || "uncategorized", categoryName: item.categoryName || "Uncategorized", categoryCode: item.categoryCode || "GEN" })).sort((a, b) => a.code.localeCompare(b.code)));
  }, (error) => onError?.(error.message));
}

export function subscribeLibraryCategories(callback: (items: LibraryCategory[]) => void, onError?: (message: string) => void): Unsubscribe {
  if (!realtimeDb) { onError?.("Firebase is not configured."); return () => {}; }
  return onValue(ref(realtimeDb, "portfolio/library/categories"), (snapshot) => {
    const value = snapshot.val() as Record<string, Omit<LibraryCategory, "id">> | null;
    callback(Object.entries(value || {}).map(([id, item]) => ({ id, ...item })).sort((a, b) => a.name.localeCompare(b.name)));
  }, (error) => onError?.(error.message));
}

export async function saveLibraryCategory(data: Pick<LibraryCategory, "name" | "code"> & Partial<Pick<LibraryCategory, "aliases">>, id?: string) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  const code = data.code.trim().toUpperCase();
  const aliases = Array.from(new Set((data.aliases || []).map((alias) => alias.trim().toUpperCase()).filter((alias) => alias && alias !== code)));
  const record = { name: data.name.trim(), code, aliases: aliases.length ? aliases : null };
  if (!record.name || !record.code) throw new Error("Category name and code are required.");
  if (!/^[A-Z0-9]{2,6}$/.test(record.code)) throw new Error("Category code must be 2–6 letters or numbers.");
  if (aliases.some((alias) => !/^[A-Z0-9]{2,6}$/.test(alias))) throw new Error("Each additional code must be 2–6 letters or numbers.");
  const existing = await get(ref(realtimeDb, "portfolio/library/categories"));
  const newCodes = new Set([record.code, ...aliases]);
  const duplicate = Object.entries((existing.val() || {}) as Record<string, Omit<LibraryCategory, "id">>).find(([categoryId, category]) => categoryId !== id && [category.code, ...(category.aliases || [])].some((existingCode) => newCodes.has(existingCode.trim().toUpperCase())));
  if (duplicate) throw new Error("One or more category codes are already in use by another category.");
  if (id) { await update(ref(realtimeDb, `portfolio/library/categories/${id}`), record); return id; }
  const created = push(ref(realtimeDb, "portfolio/library/categories"));
  if (!created.key) throw new Error("Firebase did not return a category ID.");
  await set(created, { ...record, createdAt: Date.now(), createdByUid: auth.currentUser.uid });
  return created.key;
}

export async function deleteLibraryCategory(id: string) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  const books = await get(ref(realtimeDb, "portfolio/library/books"));
  const hasBooks = Object.values((books.val() || {}) as Record<string, Pick<LibraryBook, "categoryId">>).some((book) => book.categoryId === id);
  if (hasBooks) throw new Error("Move or delete the books in this category before deleting the category.");
  await set(ref(realtimeDb, `portfolio/library/categories/${id}`), null);
}

export async function saveLibraryBook(data: Pick<LibraryBook, "categoryId" | "categoryName" | "categoryCode" | "code" | "name" | "author"> & Partial<Pick<LibraryBook, "publisher" | "language" | "romanName">>, id?: string) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  const record = { categoryId: data.categoryId, categoryName: data.categoryName.trim(), categoryCode: data.categoryCode.trim().toUpperCase(), code: data.code.trim(), name: data.name.trim(), publisher: data.publisher?.trim() || "", language: data.language?.trim() || "", author: data.author.trim(), romanName: data.romanName?.trim() || "" };
  if (!record.code || !record.name) throw new Error("Book code and book name are required.");
  const existing = await get(ref(realtimeDb, "portfolio/library/books"));
  const duplicate = Object.entries((existing.val() || {}) as Record<string, Omit<LibraryBook, "id">>).find(([bookId, book]) => bookId !== id && book.deleted !== true && normalizeLibraryBookCode(book.code) === normalizeLibraryBookCode(record.code));
  if (duplicate) throw new Error(`Book code “${record.code}” is already in use.`);
  if (id) { await update(ref(realtimeDb, `portfolio/library/books/${id}`), record); return id; }
  const created = push(ref(realtimeDb, "portfolio/library/books"));
  if (!created.key) throw new Error("Firebase did not return a book ID.");
  await set(created, { ...record, createdAt: Date.now(), createdByUid: auth.currentUser.uid });
  return created.key;
}

export async function deleteLibraryBook(id: string) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  const active = await get(ref(realtimeDb, `portfolio/library/issues`));
  const currentlyIssued = Object.values((active.val() || {}) as Record<string, Pick<LibraryIssue, "bookId" | "returnedAt">>).some((issue) => issue.bookId === id && !issue.returnedAt);
  if (currentlyIssued) throw new Error("This book is currently issued and cannot be deleted until it is returned.");
  await update(ref(realtimeDb, `portfolio/library/books/${id}`), { deleted: true, deletedAt: Date.now(), deletedByUid: auth.currentUser.uid });
}

export function subscribeLibraryIssues(callback: (items: LibraryIssue[]) => void, onError?: (message: string) => void): Unsubscribe {
  if (!realtimeDb) { onError?.("Firebase is not configured."); return () => {}; }
  return onValue(ref(realtimeDb, "portfolio/library/issues"), (snapshot) => {
    const value = snapshot.val() as Record<string, Omit<LibraryIssue, "id">> | null;
    callback(Object.entries(value || {}).map(([id, item]) => ({ id, ...item })).sort((a, b) => b.issueDate.localeCompare(a.issueDate)));
  }, (error) => onError?.(error.message));
}

export async function issueLibraryBook(data: Omit<LibraryIssue, "id" | "createdAt" | "createdByUid" | "returnedAt">) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  const active = await get(ref(realtimeDb, "portfolio/library/issues"));
  const alreadyIssued = Object.values((active.val() || {}) as Record<string, Omit<LibraryIssue, "id">>).some((item) => item.bookId === data.bookId && !item.returnedAt);
  if (alreadyIssued) throw new Error("This book is already issued.");
  const created = push(ref(realtimeDb, "portfolio/library/issues"));
  if (!created.key) throw new Error("Firebase did not return an issue ID.");
  await set(created, { ...data, createdAt: Date.now(), createdByUid: auth.currentUser.uid });
  return created.key;
}

export async function returnLibraryBook(id: string, returnedDate?: string, returnNote?: string) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  await update(ref(realtimeDb, `portfolio/library/issues/${id}`), { returnedAt: Date.now(), returnedDate: returnedDate || new Date().toISOString().slice(0, 10), returnNote: (returnNote || "").trim() });
}

export async function revertLibraryBookReturn(id: string) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  const current = await get(ref(realtimeDb, `portfolio/library/issues/${id}`));
  const record = current.val() as LibraryIssue | null;
  if (!record) throw new Error("This issue record no longer exists.");
  const allIssues = await get(ref(realtimeDb, "portfolio/library/issues"));
  const alreadyIssued = Object.entries((allIssues.val() || {}) as Record<string, Omit<LibraryIssue, "id">>).some(([issueId, issue]) => issueId !== id && issue.bookId === record.bookId && !issue.returnedAt);
  if (alreadyIssued) throw new Error("This book is already issued. Return the active issue first before undoing this return.");
  await update(ref(realtimeDb, `portfolio/library/issues/${id}`), { returnedAt: null, returnedDate: null, returnNote: null });
}

export async function updateLibraryIssue(id: string, changes: Partial<Pick<LibraryIssue, "issueDate" | "dueDate" | "returnedDate" | "returnNote">>) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  const issueDate = changes.issueDate;
  const dueDate = changes.dueDate;
  const returnedDate = changes.returnedDate;
  if (issueDate && dueDate && dueDate < issueDate) throw new Error("Return date cannot be earlier than the issue date.");
  if (issueDate && returnedDate && returnedDate < issueDate) throw new Error("Returned date cannot be earlier than the issue date.");
  const updates = Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined));
  await update(ref(realtimeDb, `portfolio/library/issues/${id}`), updates);
}

export async function deleteLibraryIssue(id: string) {
  if (!realtimeDb || !auth?.currentUser) throw new Error("Firebase is not configured or you are not signed in.");
  await remove(ref(realtimeDb, `portfolio/library/issues/${id}`));
}
