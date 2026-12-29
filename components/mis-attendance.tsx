"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Check, CircleHelp, Clock3, LoaderCircle, Search, Upload, Users, X } from "lucide-react";
import { AccessDataSettings, defaultAccessDataSettings, defaultMisAttendanceSessions, MisAttendanceSessionSetting, StudentAdmission } from "@/lib/data";
import { auth } from "@/lib/firebase";
import { pakistanToday } from "@/lib/pakistan-time";
import {
  MisAttendanceEntry,
  MisMonthlyAttendanceEntry,
  MisAttendanceStatus,
  normalizeAdmissionIdentifier,
  replaceMisMonthlyAttendance,
  saveMisAttendance,
  subscribeAccessDataSettings,
  subscribeAdmissionData,
  subscribeMisAttendance,
  subscribeMisAttendanceHistoryRange,
  subscribeMisMonthlyAttendanceRange,
  updateMisAttendanceSubject,
} from "@/lib/realtime-data";
import { hasPortfolioWriteAccess, useCurrentPerson } from "@/lib/use-current-person";
import { StudentPhoto } from "@/components/student-photo";

const statuses: MisAttendanceStatus[] = ["Present", "Absent"];
type AccessQuarter = "q1" | "q2" | "q3" | "q4";
const accessQuarters: AccessQuarter[] = ["q1", "q2", "q3", "q4"];
const formatHours = (hours: number) => `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const monthKey = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
const monthLabel = (value: string) => new Intl.DateTimeFormat("en", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${value}-01T12:00:00Z`));
type MonthlyUploadRow = { rowNumber: number; srin: string; hours: number; student?: StudentAdmission; issue?: string };
type MonthlyUploadPreview = { month: string; rows: MonthlyUploadRow[]; missing: StudentAdmission[]; previousCount: number };
function admissionMonthYear(value: string) {
  if (!value) return "";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(date);
}
const fullName = (student: Pick<StudentAdmission, "firstName" | "middleName" | "lastName">) =>
  [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ") || "Unnamed student";

function AccessHours({ hours, currentQuarterIndex, accessSettings, annualRequirement, compact = false }: { hours: number[]; currentQuarterIndex: number; accessSettings: AccessDataSettings; annualRequirement: number; compact?: boolean }) {
  const total = hours.slice(0, currentQuarterIndex + 1).reduce((sum, value) => sum + value, 0);
  if (compact) return <p className="whitespace-nowrap text-[11px] text-slate-600">{accessQuarters.slice(0, currentQuarterIndex + 1).map((quarter, index) => <span key={quarter}>{index > 0 && <span className="mx-1 text-slate-300">·</span>}Q{index + 1} {formatHours(hours[index] || 0).replace("h", "")}/{accessSettings.quarterlyRequiredHours[quarter]}</span>)}<span className="mx-1 text-slate-300">·</span><span className="font-semibold text-slate-900">Total {formatHours(total)}/{annualRequirement}h</span></p>;
  return <div className="space-y-1 text-xs text-slate-700">
    {accessQuarters.slice(0, currentQuarterIndex + 1).map((quarter, index) => <p key={quarter}><span className="font-semibold">Q{index + 1}</span> {formatHours(hours[index] || 0)} <span className="text-slate-400">/ {accessSettings.quarterlyRequiredHours[quarter]}h</span></p>)}
    <p className="border-t border-slate-100 pt-1 font-semibold text-slate-900">Total {formatHours(total)} <span className="font-normal text-slate-400">/ {annualRequirement}h</span></p>
  </div>;
}

function AttendanceStatusButtons({
  student,
  status,
  canWrite,
  onChange,
}: {
  student: StudentAdmission;
  status?: MisAttendanceStatus;
  canWrite: boolean;
  onChange: (student: StudentAdmission, status: MisAttendanceStatus) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      {statuses.map((item) => (
        <button
          type="button"
          key={item}
          disabled={!canWrite}
          aria-pressed={status === item}
          aria-label={item}
          title={item}
          onClick={() => onChange(student, item)}
          className={`inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg border px-2 text-xs font-semibold transition sm:h-auto sm:px-2.5 sm:py-1.5 ${status === item ? item === "Present" ? "border-emerald-600 bg-emerald-600 text-white" : "border-rose-600 bg-rose-600 text-white" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"}`}
        >
          {item === "Present" && <Check size={14} aria-hidden="true" />}
          {item === "Absent" && <X size={14} aria-hidden="true" />}
          <span className="hidden sm:inline">{item}</span>
        </button>
      ))}
    </div>
  );
}

export function MisAttendance() {
  const { person, loading: permissionLoading } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "mis");
  const today = pakistanToday();
  const [date, setDate] = useState(pakistanToday);
  const [savedSubjectByClass, setSavedSubjectByClass] = useState<Record<string, string>>({});
  const [selectedSessionId, setSelectedSessionId] = useState(defaultMisAttendanceSessions[0].id);
  const isFutureDate = date > today;
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [allAdmissionStudents, setAllAdmissionStudents] = useState<StudentAdmission[]>([]);
  const [sessions, setSessions] = useState<MisAttendanceSessionSetting[]>(defaultMisAttendanceSessions);
  const [attendance, setAttendance] = useState<Record<string, MisAttendanceEntry>>({});
  const [attendanceHistory, setAttendanceHistory] = useState<Record<string, Record<string, MisAttendanceEntry>>>({});
  const [monthlyAttendance, setMonthlyAttendance] = useState<Record<string, Record<string, MisMonthlyAttendanceEntry>>>({});
  const [accessSettings, setAccessSettings] = useState<AccessDataSettings>(defaultAccessDataSettings);
  const [className, setClassName] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savedAttendance, setSavedAttendance] = useState<{ savedCount: number; presentNames: string[]; subjectUpdatedCount: number } | null>(null);
  const [monthlyUpload, setMonthlyUpload] = useState<MonthlyUploadPreview | null>(null);
  const [monthlyUploadBusy, setMonthlyUploadBusy] = useState(false);
  const [monthlyFileReading, setMonthlyFileReading] = useState(false);
  const [monthlyUploadFeedback, setMonthlyUploadFeedback] = useState("");
  const monthlyFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => subscribeAdmissionData(({ students: rows, settings }) => {
    setAllAdmissionStudents(rows);
    setStudents(rows.filter((student) => student.status !== "TC" && student.status !== "Not Active"));
    setSessions(settings.attendanceSessions || defaultMisAttendanceSessions);
    setLoading(false);
  }, (message) => { setError(message); setLoading(false); }), []);
  useEffect(() => subscribeAccessDataSettings(setAccessSettings, (message) => setError(message)), []);

  useEffect(() => {
    if (sessions.length && !sessions.some((session) => session.id === selectedSessionId)) setSelectedSessionId(sessions[0].id);
  }, [sessions, selectedSessionId]);

  useEffect(() => { setSavedSubjectByClass({}); setAttendance({}); }, [date]);

  useEffect(() => {
    setLoading(true);
    return subscribeMisAttendance(date, null, (entries, savedSubjects) => {
      setAttendance(entries);
      if (savedSubjects) setSavedSubjectByClass(savedSubjects);
      setLoading(false);
    }, (message) => { setError(message); setLoading(false); });
  }, [date, sessions]);

  const classes = useMemo(() => Array.from(new Set(students.map((student) => student.recClass.trim() || "Unassigned"))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [students]);
  useEffect(() => {
    if (classes.length && !classes.includes(className)) setClassName(classes[0]);
  }, [classes, className]);
  const visibleStudents = useMemo(() => students
    .filter((student) => (student.recClass.trim() || "Unassigned") === className)
    .filter((student) => `${fullName(student)} ${student.registrationNumber} ${student.recClass}`.toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a, b) => a.recClass.localeCompare(b.recClass, undefined, { numeric: true }) || fullName(a).localeCompare(fullName(b))), [students, className, query]);
  const quarterPeriods = useMemo(() => {
    const [year, month] = date.split("-").map(Number);
    const academicStartYear = month >= accessSettings.firstQuarterStartMonth ? year : year - 1;
    return accessQuarters.map((key, index) => ({
      key,
      start: dateKey(new Date(academicStartYear, accessSettings.firstQuarterStartMonth - 1 + index * 3, 1, 12)),
      end: dateKey(new Date(academicStartYear, accessSettings.firstQuarterStartMonth - 1 + (index + 1) * 3, 0, 12)),
      requirement: accessSettings.quarterlyRequiredHours[key],
    }));
  }, [date, accessSettings]);
  useEffect(() => {
    const firstQuarter = quarterPeriods[0];
    if (!firstQuarter) return;
    return subscribeMisMonthlyAttendanceRange(firstQuarter.start.slice(0, 7), monthKey(new Date(`${date}T12:00:00`)), setMonthlyAttendance, (message) => setError(message));
  }, [date, quarterPeriods]);
  useEffect(() => {
    const firstQuarter = quarterPeriods[0];
    if (!firstQuarter) return;
    setAttendanceHistory({});
    return subscribeMisAttendanceHistoryRange(firstQuarter.start, date, setAttendanceHistory, (message) => setError(message));
  }, [date, quarterPeriods]);
  const currentQuarterIndex = Math.max(0, quarterPeriods.findIndex((quarter) => date >= quarter.start && date <= quarter.end));
  const annualAccessRequirement = accessQuarters.reduce((total, key) => total + (Number(accessSettings.quarterlyRequiredHours[key]) || 0), 0);
  const accessHoursByStudent = useMemo(() => {
    const monthlyStudentMonths = new Set(Object.entries(monthlyAttendance).flatMap(([month, entries]) => Object.values(entries).map((entry) => `${month}:${entry.studentId}`)));
    const latestByStudentDate = new Map<string, { date: string; entry: MisAttendanceEntry }>();
    Object.entries(attendanceHistory).forEach(([day, entries]) => {
      if (day > date || day < quarterPeriods[0].start) return;
      Object.values(entries).forEach((entry) => {
        const key = `${day}:${entry.studentId}`;
        const current = latestByStudentDate.get(key);
        if (!current || (Number(entry.updatedAt) || 0) >= (Number(current.entry.updatedAt) || 0)) latestByStudentDate.set(key, { date: day, entry });
      });
    });
    Object.values(attendance).forEach((entry) => {
      latestByStudentDate.set(`${date}:${entry.studentId}`, { date, entry });
    });
    const totals = new Map<string, number[]>();
    latestByStudentDate.forEach(({ date: recordDate, entry }) => {
      if (entry.status !== "Present") return;
      if (monthlyStudentMonths.has(`${recordDate.slice(0, 7)}:${entry.studentId}`)) return;
      const quarterIndex = quarterPeriods.findIndex((quarter) => recordDate >= quarter.start && recordDate <= quarter.end);
      if (quarterIndex < 0 || quarterIndex > currentQuarterIndex) return;
      const studentHours = totals.get(entry.studentId) || [0, 0, 0, 0];
      const inferredDuration = entry.sessionId === "2" || entry.sessionName?.toLowerCase().includes("curriculum") ? 2.5 : 2;
      studentHours[quarterIndex] += Number(entry.durationHours) || inferredDuration;
      totals.set(entry.studentId, studentHours);
    });
    Object.entries(monthlyAttendance).forEach(([month, entries]) => {
      const monthStart = `${month}-01`;
      if (monthStart < quarterPeriods[0].start || monthStart > date) return;
      const quarterIndex = quarterPeriods.findIndex((quarter) => monthStart >= quarter.start && monthStart <= quarter.end);
      if (quarterIndex < 0 || quarterIndex > currentQuarterIndex) return;
      Object.values(entries).forEach((entry) => {
        const studentHours = totals.get(entry.studentId) || [0, 0, 0, 0];
        studentHours[quarterIndex] += Number(entry.hours) || 0;
        totals.set(entry.studentId, studentHours);
      });
    });
    return totals;
  }, [attendance, attendanceHistory, currentQuarterIndex, date, monthlyAttendance, quarterPeriods]);
  const counts = useMemo(() => visibleStudents.reduce((total, student) => {
    const status = attendance[student.id]?.status;
    total[status === "Present" ? "Present" : "Absent"] += 1;
    return total;
  }, { Present: 0, Absent: 0 }), [visibleStudents, attendance]);
  const savedSubjectId = savedSubjectByClass[className];
  const selectedSession = sessions.find((session) => session.id === selectedSessionId);
  const subjectChangePending = Boolean(savedSubjectId && selectedSession && selectedSession.id !== savedSubjectId);
  useEffect(() => {
    if (savedSubjectId && sessions.some((session) => session.id === savedSubjectId)) setSelectedSessionId(savedSubjectId);
  }, [savedSubjectId, sessions]);
  const saveDisabled = !canWrite || isFutureDate || permissionLoading || saving || loading || !visibleStudents.length;

  function setStatus(student: StudentAdmission, status: MisAttendanceStatus) {
    setAttendance((current) => ({
      ...current,
      [student.id]: {
        studentId: student.id,
        studentName: fullName(student),
        className: student.recClass.trim() || "Unassigned",
        status,
        sessionId: selectedSession?.id,
        sessionName: selectedSession?.name,
        durationHours: selectedSession?.durationHours,
        updatedAt: Date.now(),
        markedBy: auth?.currentUser?.email || auth?.currentUser?.uid || "",
      },
    }));
    setNotice("");
  }

  function markVisible(status: MisAttendanceStatus) {
    if (isFutureDate) return;
    setAttendance((current) => {
      const next = { ...current };
      visibleStudents.forEach((student) => {
        next[student.id] = {
          studentId: student.id,
          studentName: fullName(student),
          className: student.recClass.trim() || "Unassigned",
          status,
          sessionId: selectedSession?.id,
          sessionName: selectedSession?.name,
          durationHours: selectedSession?.durationHours,
          updatedAt: Date.now(),
          markedBy: auth?.currentUser?.email || auth?.currentUser?.uid || "",
        };
      });
      return next;
    });
    setNotice("");
  }

  async function previewMonthlyUpload(file?: File) {
    if (!file) {
      setMonthlyUploadFeedback("");
      return;
    }
    setError("");
    setMonthlyFileReading(true);
    setMonthlyUploadFeedback(`Reading ${file.name}â€¦`);
    try {
      const { default: ExcelJS } = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(await file.arrayBuffer());
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new Error("The workbook has no worksheet.");
      const headerMonth = (value: unknown) => {
        if (value instanceof Date && !Number.isNaN(value.getTime())) return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}`;
        const normalized = String(value ?? "").trim().replace(/[\u00a0\u202f]/g, " ").replace(/[\u2010-\u2015]/g, "-");
        const named = normalized.match(/^([A-Za-z]+)[\s/_-]+(\d{2}|\d{4})$/);
        const numeric = normalized.match(/^(\d{1,2})[\s/_-]+(\d{2}|\d{4})$/);
        const iso = normalized.match(/^(\d{4})-(\d{1,2})$/);
        let monthIndex = -1;
        let rawYear = 0;
        if (named) {
          const months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
          const token = named[1].toLowerCase();
          monthIndex = months.findIndex((name) => name.startsWith(token) && token.length >= 3);
          rawYear = Number(named[2]);
        } else if (numeric) {
          monthIndex = Number(numeric[1]) - 1;
          rawYear = Number(numeric[2]);
        } else if (iso) {
          monthIndex = Number(iso[2]) - 1;
          rawYear = Number(iso[1]);
        }
        if (monthIndex < 0 || monthIndex > 11 || !rawYear) return "";
        const year = rawYear < 100 ? 2000 + rawYear : rawYear;
        return `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
      };
      let srinColumn = 0;
      let hoursColumn = 0;
      let month = "";
      let headerRow = 0;
      const seenHeaders = new Set<string>();
      for (let rowIndex = 1; rowIndex <= Math.min(sheet.rowCount, 10); rowIndex += 1) {
        let rowSrinColumn = 0;
        let rowHoursColumn = 0;
        let rowMonth = "";
        sheet.getRow(rowIndex).eachCell((cell, column) => {
          if (cell.text.trim()) seenHeaders.add(cell.text.trim());
          const text = cell.text.trim().replace(/[^a-z]/gi, "").toLowerCase();
          if (["sirn", "srin", "srn", "registrationnumber"].includes(text)) rowSrinColumn = column;
          const parsedMonth = headerMonth(cell.value) || headerMonth(cell.text);
          if (parsedMonth) { rowHoursColumn = column; rowMonth = parsedMonth; }
        });
        if (rowSrinColumn && rowHoursColumn && rowMonth) {
          headerRow = rowIndex;
          srinColumn = rowSrinColumn;
          hoursColumn = rowHoursColumn;
          month = rowMonth;
          break;
        }
      }
      if (!srinColumn || !hoursColumn || !month) {
        const found = Array.from(seenHeaders).slice(0, 12).join(", ");
        throw new Error(`Could not find a SIRN header and month header such as Sep-26 in the first 10 rows${found ? `. Found: ${found}` : ". No header text was detected"}.`);
      }
      const latestAdmissionDate = `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate()).padStart(2, "0")}`;
      const eligible = students.filter((student) => !student.admissionDate || student.admissionDate.slice(0, 10) <= latestAdmissionDate);
      const bySrin = new Map<string, StudentAdmission>();
      eligible.forEach((student) => {
        const srin = normalizeAdmissionIdentifier(student.registrationNumber);
        if (srin) bySrin.set(srin, student);
      });
      const anyStudentBySrin = new Map<string, StudentAdmission>();
      allAdmissionStudents.forEach((student) => {
        const srin = normalizeAdmissionIdentifier(student.registrationNumber);
        if (srin) anyStudentBySrin.set(srin, student);
      });
      const seen = new Set<string>();
      const rows: MonthlyUploadRow[] = [];
      for (let rowNumber = headerRow + 1; rowNumber <= sheet.rowCount; rowNumber += 1) {
        const row = sheet.getRow(rowNumber);
        const rawSrin = String(row.getCell(srinColumn).text || "").trim();
        const rawHours = String(row.getCell(hoursColumn).text || "").trim().replace(/,/g, "");
        if (!rawSrin && !rawHours) continue;
        const srin = normalizeAdmissionIdentifier(rawSrin);
        const hours = Number(rawHours);
        const student = bySrin.get(srin);
        const matchingStudent = anyStudentBySrin.get(srin);
        let issue = "";
        if (!srin) issue = "Missing SIRN";
        else if (seen.has(srin)) issue = "Duplicate SIRN";
        else if (!Number.isFinite(hours) || hours < 0) issue = "Hours must be zero or greater";
        else if (!student && matchingStudent?.status === "TC") {
          const transferReason = matchingStudent.tcIssueReason?.trim() || matchingStudent.transferReason?.trim();
          issue = `Student is TC${matchingStudent.firstName ? ` (${fullName(matchingStudent)})` : ""}${transferReason ? ` · Reason: ${transferReason}` : " · No transfer reason recorded"}`;
        }
        else if (!student && matchingStudent?.status === "Not Active") issue = `Student is Not Active${matchingStudent.firstName ? ` (${fullName(matchingStudent)})` : ""}`;
        else if (!student && matchingStudent?.admissionDate && matchingStudent.admissionDate.slice(0, 10) > latestAdmissionDate) issue = `Admitted after ${monthLabel(month)}`;
        else if (!student) issue = "SIRN does not match a student";
        if (srin) seen.add(srin);
        rows.push({ rowNumber, srin: rawSrin, hours, student, issue: issue || undefined });
      }
      if (!rows.length) throw new Error("No attendance rows were found below the header.");
      const missing = eligible.filter((student) => {
        const srin = normalizeAdmissionIdentifier(student.registrationNumber);
        return !srin || !seen.has(srin);
      });
      setMonthlyUpload({ month, rows, missing, previousCount: Object.keys(monthlyAttendance[month] || {}).length });
      setMonthlyUploadFeedback("");
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Unable to read this attendance file.";
      setError(message);
      setMonthlyUploadFeedback(`Could not read the file: ${message}`);
    } finally {
      setMonthlyFileReading(false);
      if (monthlyFileRef.current) monthlyFileRef.current.value = "";
    }
  }

  async function approveMonthlyUpload() {
    if (!monthlyUpload || !canWrite) return;
    setMonthlyUploadBusy(true);
    setError("");
    try {
      const entries = monthlyUpload.rows.filter((row) => row.student && !row.issue).map(({ student, hours }) => ({
        studentId: student!.id,
        studentName: fullName(student!),
        registrationNumber: student!.registrationNumber,
        className: student!.recClass.trim() || "Unassigned",
        month: monthlyUpload.month,
        hours,
        updatedAt: Date.now(),
        markedBy: auth?.currentUser?.email || auth?.currentUser?.uid || "",
        source: "monthly-upload" as const,
      }));
      await replaceMisMonthlyAttendance(monthlyUpload.month, entries);
      setNotice(`Imported ${entries.length} students for ${monthLabel(monthlyUpload.month)}. The monthly hours now count toward Access totals.`);
      setMonthlyUpload(null);
      setMonthlyUploadFeedback(`Monthly hours saved for ${monthLabel(monthlyUpload.month)}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save monthly attendance.");
    } finally {
      setMonthlyUploadBusy(false);
    }
  }

  async function save() {
    if (!canWrite) return;
    if (date > pakistanToday()) {
      setError("Attendance cannot be marked for a future date.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    setSavedAttendance(null);
    try {
      const subjectUpdatedCount = subjectChangePending && selectedSession
        ? await updateMisAttendanceSubject(date, className, selectedSession)
        : 0;
      const entries = visibleStudents.map((student) => {
        const entry = attendance[student.id];
        return {
          ...(entry || {
            studentId: student.id,
            studentName: fullName(student),
            className: student.recClass.trim() || "Unassigned",
            updatedAt: Date.now(),
            markedBy: auth?.currentUser?.email || auth?.currentUser?.uid || "",
          }),
          status: entry?.status === "Present" ? "Present" as const : "Absent" as const,
          sessionId: selectedSession?.id,
          sessionName: selectedSession?.name,
          durationHours: selectedSession?.durationHours,
        };
      });
      await saveMisAttendance(date, 1, entries);
      setSavedSubjectByClass((current) => ({ ...current, [className]: selectedSession?.id || selectedSessionId }));
      if (entries.length) {
        setSavedAttendance({
          savedCount: entries.length,
          presentNames: entries.filter((entry) => entry.status === "Present").map((entry) => entry.studentName || "Student").sort((a, b) => a.localeCompare(b)),
          subjectUpdatedCount,
        });
      } else if (subjectUpdatedCount) {
        setNotice(`Subject updated for ${subjectUpdatedCount} saved attendance records across this class's hours.`);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save attendance.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <section className="card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto] lg:items-end sm:p-5">
        <label><span className="label">Attendance date</span><input className="input" type="date" max={today} value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label><span className="label">Class</span><select className="input" value={className} onChange={(event) => setClassName(event.target.value)}><option value="" disabled>Select class</option>{classes.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label className="sm:col-span-2 lg:col-span-1"><span className="label">Subject · one per class/day</span><select className="input" aria-label="Select subject" value={selectedSessionId} onChange={(event) => setSelectedSessionId(event.target.value)}>{sessions.map((session) => <option key={session.id} value={session.id}>{session.name} · {session.durationHours}h</option>)}</select></label>
        <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800"><Users size={17} />{visibleStudents.length} students</div>
      </section>

      <section className="card p-4 pb-24 sm:p-5 lg:pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-lg font-bold text-slate-900">Student attendance · {selectedSession?.name || "Subject"}</h2><p className="mt-1 text-sm text-slate-500">Mark each student present or absent for this class and date. Subject duration: {selectedSession?.durationHours ?? 1} hr.</p></div>
          <div className="flex flex-wrap gap-2 text-xs font-semibold"><span className="rounded-full bg-emerald-50 px-3 py-1.5 text-emerald-700">Present {counts.Present}</span><span className="rounded-full bg-rose-50 px-3 py-1.5 text-rose-700">Absent {counts.Absent}</span><span className="rounded-full bg-blue-50 px-3 py-1.5 text-blue-700">Duration {selectedSession?.durationHours ?? 1} hr</span></div>
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative block sm:w-80"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search students" /></label>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={() => { setError(""); setMonthlyUploadFeedback("Choose an .xlsx file with SIRN and a month column, for example Sep-26."); monthlyFileRef.current?.click(); }} disabled={!canWrite || monthlyUploadBusy || monthlyFileReading} className="btn-secondary !px-3 !py-2 text-xs">{monthlyFileReading ? <LoaderCircle size={14} className="animate-spin"/> : <Upload size={14}/>}<span className="ml-1">{monthlyFileReading ? "Reading fileâ€¦" : "Upload monthly hours"}</span></button><input ref={monthlyFileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(event) => void previewMonthlyUpload(event.target.files?.[0])}/><button type="button" onClick={() => markVisible("Present")} disabled={!canWrite || isFutureDate || !visibleStudents.length} className="btn-secondary !px-3 !py-2 text-xs">Mark visible present</button><button type="button" onClick={() => markVisible("Absent")} disabled={!canWrite || isFutureDate || !visibleStudents.length} className="btn-secondary !px-3 !py-2 text-xs">Mark visible absent</button><button type="button" onClick={() => void save()} disabled={saveDisabled} className="btn-primary !px-3 !py-2 text-xs">{saving ? "Saving..." : "Save attendance"}</button></div>
        </div>
        {monthlyUploadFeedback && <p role="status" className={`mt-3 flex items-center gap-2 rounded-lg p-3 text-sm ${monthlyFileReading ? "bg-blue-50 text-blue-800" : monthlyUploadFeedback.startsWith("Could not") ? "bg-rose-50 text-rose-800" : "bg-slate-50 text-slate-700"}`}>{monthlyFileReading && <LoaderCircle size={15} className="animate-spin"/>}{monthlyUploadFeedback}</p>}
        {isFutureDate && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Attendance cannot be marked for a future date.</p>}

        {loading ? <p className="py-10 text-center text-sm text-slate-400">Loading attendance...</p> : visibleStudents.length ? <>
          <div className="mt-4 space-y-3 lg:hidden">
            {visibleStudents.map((student) => {
              const currentStatus = attendance[student.id]?.status;
              const status = currentStatus === "Present" ? "Present" : "Absent";
              return <article key={student.id} className="rounded-xl border border-slate-200 p-2">
                <div className="flex items-center gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <StudentPhoto name={fullName(student)} photoUrl={student.profilePhotoUrl} sizeClassName="h-10 w-10" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-start gap-1 text-sm font-semibold leading-tight text-slate-900"><span className="line-clamp-2 min-w-0 break-words">{fullName(student)}</span>{student.status === "Pending" && <span title="Admission pending approval" aria-label="Admission pending approval" className="inline-flex shrink-0 items-center text-amber-600"><Clock3 size={14} /></span>}</p>
                      <p className="truncate text-[11px] text-slate-500">{student.registrationNumber || "No registration number"}{admissionMonthYear(student.admissionDate) && ` · ${admissionMonthYear(student.admissionDate)}`} · {student.recClass || "Unassigned"}</p>
                    </div>
                  </div>
                  <AttendanceStatusButtons student={student} status={status} canWrite={canWrite && !isFutureDate} onChange={setStatus} />
                </div>
                <div className="mt-2 border-t border-slate-100 pt-2"><AccessHours hours={accessHoursByStudent.get(student.id) || [0, 0, 0, 0]} currentQuarterIndex={currentQuarterIndex} accessSettings={accessSettings} annualRequirement={annualAccessRequirement} compact /></div>
              </article>;
            })}
          </div>
          <div className="mt-4 hidden overflow-x-auto rounded-xl border border-slate-200 lg:block">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Class</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Access hours · quarter progress</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{visibleStudents.map((student) => {
                const currentStatus = attendance[student.id]?.status;
                const status = currentStatus === "Present" ? "Present" : "Absent";
                return <tr key={student.id}><td className="px-4 py-3"><div className="flex items-center gap-3"><StudentPhoto name={fullName(student)} photoUrl={student.profilePhotoUrl} sizeClassName="h-10 w-10" /><div className="min-w-0"><p className="flex items-center gap-1.5 font-semibold text-slate-900">{fullName(student)}{student.status === "Pending" && <span title="Admission pending approval" aria-label="Admission pending approval" className="inline-flex items-center text-amber-600"><Clock3 size={14} /></span>}</p><p className="mt-0.5 text-xs text-slate-500">{student.registrationNumber || "No registration number"}{admissionMonthYear(student.admissionDate) && ` · ${admissionMonthYear(student.admissionDate)}`}</p></div></div></td><td className="px-4 py-3 text-slate-600">{student.recClass || "Unassigned"}</td><td className="px-4 py-3"><AttendanceStatusButtons student={student} status={status} canWrite={canWrite && !isFutureDate} onChange={setStatus} /></td><td className="px-4 py-3"><AccessHours hours={accessHoursByStudent.get(student.id) || [0, 0, 0, 0]} currentQuarterIndex={currentQuarterIndex} accessSettings={accessSettings} annualRequirement={annualAccessRequirement} compact /></td></tr>;
              })}</tbody>
            </table>
          </div>
        </> : <div className="py-10 text-center text-sm text-slate-500"><CircleHelp className="mx-auto mb-2 h-5 w-5 text-slate-300" />No students match this class and search.</div>}
        {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        {notice && <p role="status" className="mt-4 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700"><Check size={16} />{notice}</p>}
        {!permissionLoading && !canWrite && <p className="mt-4 text-xs text-slate-500">Read-only access. Ask a MIS administrator to grant write access to record attendance.</p>}
        <div className="mt-4 flex justify-end"><button type="button" onClick={() => void save()} disabled={saveDisabled} className="btn-primary">{saving ? "Saving..." : "Save attendance"}</button></div>
      </section>
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 p-3 shadow-[0_-4px_16px_rgba(15,23,42,0.08)] backdrop-blur lg:hidden"><button type="button" onClick={() => void save()} disabled={saveDisabled} className="btn-primary w-full">{saving ? "Saving..." : "Save attendance"}</button></div>
      {savedAttendance && <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-3" role="dialog" aria-modal="true" aria-labelledby="attendance-saved-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setSavedAttendance(null); }}>
        <section className="card max-h-[85vh] w-full max-w-lg overflow-hidden p-0 shadow-2xl">
          <div className="border-b border-slate-100 p-5"><h2 id="attendance-saved-title" className="text-lg font-bold text-slate-900">Attendance saved</h2><p className="mt-1 text-sm text-slate-500">Saved attendance for {savedAttendance.savedCount} student{savedAttendance.savedCount === 1 ? "" : "s"} on {date}.{savedAttendance.subjectUpdatedCount > 0 ? ` Updated the subject for ${savedAttendance.subjectUpdatedCount} saved records across this class’s hours.` : ""}</p></div>
          <div className="max-h-[55vh] overflow-y-auto p-5"><h3 className="text-sm font-semibold text-slate-800">Marked present ({savedAttendance.presentNames.length})</h3>{savedAttendance.presentNames.length ? <ul className="mt-3 space-y-2">{savedAttendance.presentNames.map((name, index) => <li key={`${name}-${index}`} className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800">{name}</li>)}</ul> : <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">No students were marked present.</p>}</div>
          <div className="flex justify-end border-t border-slate-100 p-4"><button type="button" autoFocus onClick={() => setSavedAttendance(null)} className="btn-primary">Done</button></div>
        </section>
      </div>}
      {monthlyUpload && <div className="fixed inset-0 z-[90] grid place-items-center bg-slate-950/50 p-3" role="dialog" aria-modal="true" aria-labelledby="monthly-upload-title" onMouseDown={(event) => { if (event.target === event.currentTarget && !monthlyUploadBusy) setMonthlyUpload(null); }}>
        <section className="card flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden p-0 shadow-2xl">
          <header className="border-b border-slate-100 p-5"><h2 id="monthly-upload-title" className="text-lg font-bold text-slate-900">Review monthly attendance</h2><p className="mt-1 text-sm text-slate-500">{monthLabel(monthlyUpload.month)} · {monthlyUpload.rows.filter((row) => row.student && !row.issue).length} matched rows. Each row adds one monthly hours entry and does not create daily Present/Absent marks.</p></header>
          <div className="overflow-y-auto p-5 space-y-4">
            <div className="rounded-lg bg-blue-50 p-3 text-sm text-blue-900">Approving replaces the previous monthly upload for {monthLabel(monthlyUpload.month)}. Students admitted after that month are excluded from the missing list.</div>
            {monthlyUpload.previousCount > 0 && <p className="text-sm font-semibold text-amber-800">This month already has {monthlyUpload.previousCount} monthly records; approval will replace them.</p>}
            {monthlyUpload.rows.some((row) => row.issue) && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3"><h3 className="flex items-center gap-2 font-bold text-rose-800"><AlertTriangle size={16}/>Rows skipped from this upload</h3><p className="mt-1 text-xs text-rose-800">These rows will not be imported. Approval will save the matched rows listed below.</p><ul className="mt-2 max-h-36 space-y-1 overflow-auto text-sm text-rose-800">{monthlyUpload.rows.filter((row) => row.issue).map((row) => <li key={row.rowNumber}>Row {row.rowNumber} | SIRN {row.srin || "missing"} | {Number.isFinite(row.hours) ? `${formatHours(row.hours)} in file` : "Invalid hours value"} | {row.issue}</li>)}</ul></div>}
            <div><h3 className="font-bold text-slate-900">Matched students ({monthlyUpload.rows.filter((row) => row.student && !row.issue).length})</h3><div className="mt-2 max-h-48 overflow-auto rounded-lg border border-slate-200"><table className="w-full text-left text-sm"><thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-3 py-2">SIRN</th><th className="px-3 py-2">Student</th><th className="px-3 py-2">Class</th><th className="px-3 py-2 text-right">Hours</th></tr></thead><tbody className="divide-y divide-slate-100">{monthlyUpload.rows.filter((row) => row.student && !row.issue).map((row) => <tr key={row.rowNumber}><td className="px-3 py-2">{row.student!.registrationNumber}</td><td className="px-3 py-2">{fullName(row.student!)}</td><td className="px-3 py-2">{row.student!.recClass}</td><td className="px-3 py-2 text-right font-semibold">{formatHours(row.hours)}</td></tr>)}</tbody></table></div></div>
            <div className="rounded-lg bg-amber-50 p-3"><h3 className="flex items-center gap-2 font-bold text-amber-900"><AlertTriangle size={16}/>Eligible students missing from file ({monthlyUpload.missing.length})</h3><p className="mt-1 text-xs text-amber-800">These students were admitted on or before the last day of this month. Later admissions are not listed.</p>{monthlyUpload.missing.length > 0 && <ul className="mt-2 grid max-h-28 grid-cols-1 gap-x-4 overflow-auto text-sm text-amber-900 sm:grid-cols-2">{monthlyUpload.missing.map((student) => <li key={student.id}>{student.registrationNumber || "No SIRN"} · {fullName(student)}</li>)}</ul>}</div>
          </div>
          {error && <p role="alert" className="mx-5 mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">Unable to save monthly attendance: {error}</p>}
          <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-100 p-4"><button type="button" className="btn-secondary" disabled={monthlyUploadBusy} onClick={() => setMonthlyUpload(null)}>Cancel</button><button type="button" className="btn-primary inline-flex items-center justify-center gap-2" disabled={monthlyUploadBusy || !monthlyUpload.rows.some((row) => row.student && !row.issue)} onClick={() => void approveMonthlyUpload()}>{monthlyUploadBusy && <LoaderCircle size={16} className="animate-spin" aria-hidden="true"/>}{monthlyUploadBusy ? "Uploading..." : monthlyUpload.rows.some((row) => row.issue) ? "Approve matched rows" : "Approve and replace month"}</button></footer>
        </section>
      </div>}
    </div>
  );
}
