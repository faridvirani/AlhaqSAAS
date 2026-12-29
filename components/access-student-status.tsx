"use client";

import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import { AccessTabs } from "@/components/access-tabs";
import { StudentPhoto } from "@/components/student-photo";
import { AccessDataSettings, AccessQuarterReason, AccessStudentTracking, defaultAccessDataSettings, StudentAdmission } from "@/lib/data";
import { MisAttendanceEntry, MisMonthlyAttendanceEntry, saveAccessStudentTracking, subscribeAccessDataSettings, subscribeAccessStudentTracking, subscribeLibraryStudents, subscribeMisAttendanceHistoryRange, subscribeMisMonthlyAttendanceRange } from "@/lib/realtime-data";
import { pakistanToday } from "@/lib/pakistan-time";
import { hasPortfolioWriteAccess, useCurrentPerson } from "@/lib/use-current-person";

type QuarterKey = "q1" | "q2" | "q3" | "q4";
type AccessFilter = "all" | "above" | "below";
type AccessSort = "name" | "hours-desc" | "hours-asc";
type SirnFilter = "all" | "with" | "without";
type QuarterHours = Record<QuarterKey, number>;
type AccessStudentRow = { id: string; name: string; className: string; registrationNumber?: string; admissionDate?: string; photoUrl?: string; quarters: QuarterHours; approachStatus: string; approachReason: string; approachReasonDetails: string };
const quarterKeys: QuarterKey[] = ["q1", "q2", "q3", "q4"];
const emptyQuarterReasons: Record<QuarterKey, AccessQuarterReason> = {
  q1: { reason: "", reasonDetails: "" }, q2: { reason: "", reasonDetails: "" },
  q3: { reason: "", reasonDetails: "" }, q4: { reason: "", reasonDetails: "" },
};

function OtherReasonInput({ value, disabled, onSave }: { value: string; disabled: boolean; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return <input className="input mt-2 w-full min-w-0 !px-2 !text-sm" value={draft} disabled={disabled} placeholder="Write the reason" onChange={(event) => setDraft(event.target.value)} onBlur={() => { if (draft !== value) onSave(draft.trim()); }} />;
}

function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function studentName(student: Pick<StudentAdmission, "firstName" | "middleName" | "lastName">) {
  return [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ") || "Unnamed student";
}

function formatHours(value: number) {
  return `${Number.isInteger(value) ? value : value.toFixed(1)}h`;
}

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

function admissionMonthYear(value?: string) {
  if (!value) return "";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(date);
}

export function AccessStudentStatus() {
  const { person } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "access");
  const [settings, setSettings] = useState<AccessDataSettings>(defaultAccessDataSettings);
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [history, setHistory] = useState<Record<string, Record<string, MisAttendanceEntry>>>({});
  const [monthlyHistory, setMonthlyHistory] = useState<Record<string, Record<string, MisMonthlyAttendanceEntry>>>({});
  const [tracking, setTracking] = useState<Record<string, AccessStudentTracking>>({});
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, AccessStudentTracking>>({});
  const [savingTracking, setSavingTracking] = useState(false);
  const [academicStartYear, setAcademicStartYear] = useState(Number(pakistanToday().slice(0, 4)));
  const [className, setClassName] = useState("All classes");
  const [quarterFilter, setQuarterFilter] = useState<QuarterKey | "all">("all");
  const [accessFilter, setAccessFilter] = useState<AccessFilter>("all");
  const [accessSort, setAccessSort] = useState<AccessSort>("name");
  const [hoursBelowFilter, setHoursBelowFilter] = useState("all");
  const [sirnFilter, setSirnFilter] = useState<SirnFilter>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => subscribeAccessDataSettings(setSettings, (message) => setError(message)), []);
  useEffect(() => subscribeLibraryStudents((items) => {
    setStudents(items.filter((student) => student.status !== "TC" && student.status !== "Not Active"));
    setLoading(false);
  }, (message) => { setError(message); setLoading(false); }), []);
  useEffect(() => subscribeAccessStudentTracking(setTracking, (message) => setError(message)), []);
  useEffect(() => {
    const today = new Date(`${pakistanToday()}T12:00:00`);
    const year = today.getFullYear();
    setAcademicStartYear(today.getMonth() + 1 >= settings.firstQuarterStartMonth ? year : year - 1);
  }, [settings.firstQuarterStartMonth]);

  const quarters = useMemo(() => quarterKeys.map((key, index) => {
    const start = new Date(academicStartYear, settings.firstQuarterStartMonth - 1 + index * 3, 1, 12);
    const end = new Date(academicStartYear, settings.firstQuarterStartMonth - 1 + (index + 1) * 3, 0, 12);
    const monthLabel = `${new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(academicStartYear, settings.firstQuarterStartMonth - 1 + index * 3, 1, 12))}–${new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(academicStartYear, settings.firstQuarterStartMonth - 1 + index * 3 + 2, 1, 12))}`;
    return { key, label: `Q${index + 1}`, monthLabel, start: dateKey(start), end: dateKey(end), requirement: settings.quarterlyRequiredHours[key] };
  }), [academicStartYear, settings]);
  const todayKey = pakistanToday();
  const today = new Date(`${todayKey}T12:00:00`);
  const currentAcademicStartYear = today.getMonth() + 1 >= settings.firstQuarterStartMonth ? today.getFullYear() : today.getFullYear() - 1;
  const evaluatedQuarters = useMemo(() => {
    if (academicStartYear < currentAcademicStartYear) return quarters;
    if (academicStartYear > currentAcademicStartYear) return [];
    const currentIndex = quarters.findIndex((quarter) => todayKey >= quarter.start && todayKey <= quarter.end);
    return currentIndex < 0 ? [] : quarters.slice(0, currentIndex + 1);
  }, [academicStartYear, currentAcademicStartYear, quarters, todayKey]);
  useEffect(() => {
    const firstQuarter = quarters[0];
    const lastQuarter = quarters[quarters.length - 1];
    if (!firstQuarter || !lastQuarter) return;
    setHistory({});
    return subscribeMisAttendanceHistoryRange(firstQuarter.start, lastQuarter.end, setHistory, (message) => setError(message));
  }, [quarters]);
  useEffect(() => {
    const firstQuarter = quarters[0];
    const lastQuarter = quarters[quarters.length - 1];
    if (!firstQuarter || !lastQuarter) return;
    const startMonth = firstQuarter.start.slice(0, 7);
    const endMonth = lastQuarter.end.slice(0, 7);
    setMonthlyHistory({});
    return subscribeMisMonthlyAttendanceRange(startMonth, endMonth, setMonthlyHistory, (message) => setError(message));
  }, [quarters]);
  const annualRequirement = evaluatedQuarters.reduce((sum, quarter) => sum + (Number(quarter.requirement) || 0), 0);

  const rows = useMemo(() => {
    const latestByStudentDate = new Map<string, { date: string; entry: MisAttendanceEntry }>();
    const start = quarters[0]?.start;
    const end = quarters[3]?.end;
    Object.entries(history).forEach(([day, entries]) => {
      if (!start || !end || day < start || day > end) return;
      Object.values(entries).forEach((entry) => {
        const key = `${day}:${entry.studentId}`;
        const current = latestByStudentDate.get(key);
        if (!current || (Number(entry.updatedAt) || 0) >= (Number(current.entry.updatedAt) || 0)) latestByStudentDate.set(key, { date: day, entry });
      });
    });

    const hoursByStudent = new Map<string, QuarterHours>();
    const monthlyEntries = Object.entries(monthlyHistory).flatMap(([month, entries]) => Object.values(entries).map((entry) => ({ month, entry })));
    const importedMonthKeys = new Set(monthlyEntries.map(({ month, entry }) => `${month}:${entry.studentId}`));
    latestByStudentDate.forEach(({ date, entry }) => {
      if (entry.status !== "Present") return;
      if (importedMonthKeys.has(`${date.slice(0, 7)}:${entry.studentId}`)) return;
      const quarter = quarters.find((item) => date >= item.start && date <= item.end);
      if (!quarter) return;
      const hours = hoursByStudent.get(entry.studentId) || { q1: 0, q2: 0, q3: 0, q4: 0 };
      const inferredDuration = entry.sessionId === "2" || entry.sessionName?.toLowerCase().includes("curriculum") ? 2.5 : 2;
      hours[quarter.key] += Number(entry.durationHours) || inferredDuration;
      hoursByStudent.set(entry.studentId, hours);
    });
    monthlyEntries.forEach(({ month, entry }) => {
      const quarter = quarters.find((item) => month >= item.start.slice(0, 7) && month <= item.end.slice(0, 7));
      if (!quarter) return;
      const hours = hoursByStudent.get(entry.studentId) || { q1: 0, q2: 0, q3: 0, q4: 0 };
      hours[quarter.key] += Number(entry.hours) || 0;
      hoursByStudent.set(entry.studentId, hours);
    });

    const studentIds = new Set(students.map((student) => student.id));
    const rows: AccessStudentRow[] = students.map((student) => ({
      id: student.id,
      name: studentName(student),
      className: student.recClass?.trim() || "Unassigned",
      registrationNumber: student.registrationNumber,
      admissionDate: student.admissionDate,
      photoUrl: student.profilePhotoUrl,
      approachStatus: (trackingDrafts[student.id] || tracking[student.id])?.approachStatus || settings.approachOptions[0] || "",
      approachReason: (trackingDrafts[student.id] || tracking[student.id])?.approachReason || "",
      approachReasonDetails: (trackingDrafts[student.id] || tracking[student.id])?.approachReasonDetails || "",
      quarters: hoursByStudent.get(student.id) || { q1: 0, q2: 0, q3: 0, q4: 0 },
    }));
    latestByStudentDate.forEach(({ entry }) => {
      if (studentIds.has(entry.studentId)) return;
      studentIds.add(entry.studentId);
      rows.push({
        id: entry.studentId,
        name: entry.studentName || entry.studentId,
        className: entry.className || "Unassigned",
        registrationNumber: students.find((student) => student.id === entry.studentId)?.registrationNumber,
        admissionDate: students.find((student) => student.id === entry.studentId)?.admissionDate,
        photoUrl: students.find((student) => student.id === entry.studentId)?.profilePhotoUrl,
        approachStatus: (trackingDrafts[entry.studentId] || tracking[entry.studentId])?.approachStatus || settings.approachOptions[0] || "",
        approachReason: (trackingDrafts[entry.studentId] || tracking[entry.studentId])?.approachReason || "",
        approachReasonDetails: (trackingDrafts[entry.studentId] || tracking[entry.studentId])?.approachReasonDetails || "",
        quarters: hoursByStudent.get(entry.studentId) || { q1: 0, q2: 0, q3: 0, q4: 0 },
      });
    });
    return rows.sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }) || a.name.localeCompare(b.name));
  }, [history, monthlyHistory, quarters, settings.approachOptions, students, tracking, trackingDrafts]);

  function updateTrackingDraft(studentId: string, changes: Partial<AccessStudentTracking>) {
    const current = trackingDrafts[studentId] || tracking[studentId] || {
      quarterReasons: emptyQuarterReasons,
      approachStatus: settings.approachOptions[0] || "",
      approachReason: "",
      approachReasonDetails: "",
    };
    setTrackingDrafts((drafts) => ({ ...drafts, [studentId]: { ...current, ...changes } }));
  }

  async function saveTrackingChanges() {
    const pending = trackingDrafts;
    if (!Object.keys(pending).length) return;
    setSavingTracking(true);
    setError("");
    try {
      await Promise.all(Object.entries(pending).map(([studentId, value]) => saveAccessStudentTracking(studentId, value)));
      setTracking((current) => ({ ...current, ...pending }));
      setTrackingDrafts({});
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save Student Access changes.");
    } finally {
      setSavingTracking(false);
    }
  }

  function updateApproachStatus(studentId: string, approachStatus: string) {
    updateTrackingDraft(studentId, { approachStatus });
  }

  function updateApproachReason(studentId: string, approachReason: string) {
    updateTrackingDraft(studentId, { approachReason });
  }

  function updateApproachReasonDetails(studentId: string, approachReasonDetails: string) {
    updateTrackingDraft(studentId, { approachReasonDetails });
  }

  const classes = Array.from(new Set(rows.map((row) => row.className))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const visibleQuarters = quarterFilter === "all" ? evaluatedQuarters : evaluatedQuarters.filter((quarter) => quarter.key === quarterFilter);
  const classFilteredRows = className === "All classes" ? rows : rows.filter((row) => row.className === className);
  const accessStatusFor = (row: AccessStudentRow) => evaluatedQuarters.length > 0 && evaluatedQuarters.every((quarter) => row.quarters[quarter.key] >= quarter.requirement);
  const hoursToDateFor = (row: AccessStudentRow) => evaluatedQuarters.reduce((sum, quarter) => sum + row.quarters[quarter.key], 0);
  const filteredRows = classFilteredRows
    .filter((row) => accessFilter === "all" || (accessFilter === "above" ? accessStatusFor(row) : !accessStatusFor(row)))
    .filter((row) => sirnFilter === "all" || (sirnFilter === "with" ? Boolean(row.registrationNumber?.trim()) : !row.registrationNumber?.trim()))
    .filter((row) => {
      if (hoursBelowFilter === "all") return true;
      const hours = hoursToDateFor(row);
      return hoursBelowFilter === "zero" ? hours === 0 : hours < Number(hoursBelowFilter);
    })
    .sort((a, b) => {
      if (accessSort === "name") return a.className.localeCompare(b.className, undefined, { numeric: true }) || a.name.localeCompare(b.name);
      const hoursA = hoursToDateFor(a);
      const hoursB = hoursToDateFor(b);
      return (accessSort === "hours-desc" ? hoursB - hoursA : hoursA - hoursB) || a.name.localeCompare(b.name);
    });
  const filteredAccessCount = evaluatedQuarters.length ? filteredRows.filter((row) => evaluatedQuarters.every((quarter) => row.quarters[quarter.key] >= quarter.requirement)).length : 0;
  const belowCount = filteredRows.length - filteredAccessCount;
  useEffect(() => {
    if (quarterFilter !== "all" && !evaluatedQuarters.some((quarter) => quarter.key === quarterFilter)) setQuarterFilter("all");
  }, [evaluatedQuarters, quarterFilter]);
  function exportAccessData() {
    const escapeCsv = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const headers = [
      "SIRN",
      "Student",
      "Admission date",
      "Class",
      ...visibleQuarters.map((quarter) => `${quarter.label} hours`),
      "Total hours",
      "Access target hours",
      "Access status",
      "Approached?",
      "Reason",
      "Reason details",
    ];
    const csvRows = filteredRows.map((row) => [
      row.registrationNumber || "",
      row.name,
      row.admissionDate || "",
      row.className,
      ...visibleQuarters.map((quarter) => row.quarters[quarter.key]),
      evaluatedQuarters.reduce((sum, quarter) => sum + row.quarters[quarter.key], 0),
      annualRequirement,
      accessStatusFor(row) ? "Above access" : "Below access",
      row.approachStatus,
      row.approachReason,
      row.approachReasonDetails,
    ]);
    const csv = [headers, ...csvRows].map((row) => row.map(escapeCsv).join(",")).join("\r\n");
    const file = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    const safeClass = className.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "all-classes";
    link.href = url;
    link.download = `student-access-${safeClass}-${academicStartYear}-${todayKey}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const yearOptions = useMemo(() => {
    const years = new Set<number>();
    Object.entries(history).forEach(([day, entries]) => {
      if (!Object.keys(entries || {}).length || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
      const [year, month] = day.split("-").map(Number);
      years.add(month >= settings.firstQuarterStartMonth ? year : year - 1);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [history, settings.firstQuarterStartMonth]);

  useEffect(() => {
    if (yearOptions.length && !yearOptions.includes(academicStartYear)) setAcademicStartYear(yearOptions[0]);
  }, [academicStartYear, yearOptions]);

  return <AppShell>
    <PageHeader title="Student Access" subtitle="Check each student’s attendance hours against the quarterly Access requirements." />
    <AccessTabs activeTab="students" />
    <section className="card p-4 pb-28 sm:p-5 sm:pb-28 lg:pb-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div><h2 className="text-lg font-bold text-slate-900">Quarterly Attendance Status</h2><p className="mt-1 text-sm text-slate-500">Access status is based on quarters reached as of today ({annualRequirement} hr target).</p></div>
        <div className="grid w-full grid-cols-2 gap-3 sm:w-auto sm:grid-cols-2 lg:grid-cols-5">
          <label className="sm:w-48"><span className="label">Class</span><select className="input" value={className} onChange={(event) => setClassName(event.target.value)}><option>All classes</option>{classes.map((name) => <option key={name}>{name}</option>)}</select></label>
          <label className="sm:w-48"><span className="label">Quarter</span><select className="input" value={quarterFilter} onChange={(event) => setQuarterFilter(event.target.value as QuarterKey | "all")}><option value="all">All quarters</option>{evaluatedQuarters.map((quarter) => <option key={quarter.key} value={quarter.key}>{quarter.label} · {quarter.requirement}h</option>)}</select></label>
          <label className="sm:w-48"><span className="label">Access status</span><select className="input" value={accessFilter} onChange={(event) => setAccessFilter(event.target.value as AccessFilter)}><option value="all">All statuses</option><option value="above">Above access</option><option value="below">Below access</option></select></label>
          <label className="sm:w-48"><span className="label">SIRN</span><select className="input" value={sirnFilter} onChange={(event) => setSirnFilter(event.target.value as SirnFilter)}><option value="all">All students</option><option value="with">With SIRN</option><option value="without">Without SIRN</option></select></label>
          <label className="sm:w-48"><span className="label">Total hours</span><select className="input" value={hoursBelowFilter} onChange={(event) => setHoursBelowFilter(event.target.value)}><option value="all">All hours</option><option value="zero">0h</option><option value="5">Below 5h</option>{Array.from({ length: 7 }, (_, index) => (index + 1) * 10).map((hours) => <option key={hours} value={hours}>Below {hours}h</option>)}<option value="76">Below 76h</option></select></label>
          <label className="sm:w-48"><span className="label">Sort by</span><select className="input" value={accessSort} onChange={(event) => setAccessSort(event.target.value as AccessSort)}><option value="name">Student name</option><option value="hours-desc">Hours: high to low</option><option value="hours-asc">Hours: low to high</option></select></label>
          <label className="col-span-2 sm:col-span-1 sm:w-48"><span className="label">Academic year</span><select className="input" value={academicStartYear} disabled={!yearOptions.length} onChange={(event) => setAcademicStartYear(Number(event.target.value))}>{yearOptions.length ? yearOptions.map((year) => <option key={year} value={year}>{year}–{year + 1}</option>) : <option value={academicStartYear}>No attendance data</option>}</select></label>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2">
        <div className="rounded-xl bg-blue-50 p-2 text-center sm:p-3"><p className="text-lg font-bold text-blue-800 sm:text-xl">{filteredRows.length}</p><p className="whitespace-nowrap text-[9px] font-semibold text-blue-700 sm:text-[11px]">Students</p></div>
        <div className="rounded-xl bg-emerald-50 p-2 text-center sm:p-3"><p className="text-lg font-bold text-emerald-700 sm:text-xl">{filteredAccessCount}</p><p className="whitespace-nowrap text-[9px] font-semibold text-emerald-700 sm:text-[11px]">Meets Access target</p></div>
        <div className="rounded-xl bg-amber-50 p-2 text-center sm:p-3"><p className="text-lg font-bold text-amber-700 sm:text-xl">{belowCount}</p><p className="whitespace-nowrap text-[9px] font-semibold text-amber-700 sm:text-[11px]">Below target</p></div>
      </div>
      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" className="btn-secondary w-full sm:w-auto" disabled={!filteredRows.length} onClick={exportAccessData}><Download size={15} />Export data</button>
        {canWrite && <button type="button" className="btn-primary w-full sm:w-auto" disabled={savingTracking || !Object.keys(trackingDrafts).length} onClick={() => void saveTrackingChanges()}>{savingTracking ? "Saving..." : "Save Changes"}</button>}
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {loading ? <p className="py-10 text-center text-sm text-slate-400">Loading students...</p> : filteredRows.length ? <>
        <div className="mt-4 space-y-3 lg:hidden">{filteredRows.map((row) => {
          const total = evaluatedQuarters.reduce((sum, quarter) => sum + row.quarters[quarter.key], 0);
          const meets = accessStatusFor(row);
          const isApproached = row.approachStatus && !/^(not |no\b)/i.test(row.approachStatus.trim());
          return <article key={row.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
            <div className="flex min-w-0 items-start gap-2">
              <StudentPhoto name={row.name} photoUrl={row.photoUrl} />
              <div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold leading-snug text-slate-900">{firstName(row.name)}</p><p className="mt-0.5 text-xs text-slate-500">{row.className}</p><p className="truncate text-[10px] text-slate-400">SIRN {row.registrationNumber || "—"}{admissionMonthYear(row.admissionDate) && ` · ${admissionMonthYear(row.admissionDate)}`}</p></div>
              <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${meets ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{meets ? "Above access" : "Below access"}</span>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2 text-xs"><span className="text-slate-500">Total hours</span><span className="font-semibold text-slate-800">{formatHours(total)} <span className="font-normal text-slate-400">/ {annualRequirement}h</span></span></div>
            <div className={`mt-3 grid gap-2 ${visibleQuarters.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>{visibleQuarters.map((quarter) => {
              const meetsQuarter = row.quarters[quarter.key] >= quarter.requirement;
              return <div key={quarter.key} className="min-w-0 rounded-lg bg-slate-50 p-2">
                {visibleQuarters.length === 1 ? <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1"><span className="text-xs font-semibold text-slate-700">{quarter.label} · {quarter.monthLabel} · {quarter.requirement}h</span><span className={`text-sm ${meetsQuarter ? "font-semibold text-emerald-700" : "text-slate-700"}`}>{formatHours(row.quarters[quarter.key])} <span className="text-xs font-normal text-slate-400">/ {quarter.requirement}h</span></span></div> : <><div className="flex flex-wrap items-baseline justify-between gap-x-1"><span className="text-xs font-semibold text-slate-700">{quarter.label} · {quarter.requirement}h</span><span className="text-[10px] text-slate-400">{quarter.monthLabel}</span></div><p className={`mt-1 text-sm ${meetsQuarter ? "font-semibold text-emerald-700" : "text-slate-700"}`}>{formatHours(row.quarters[quarter.key])} <span className="text-xs font-normal text-slate-400">/ {quarter.requirement}h</span></p></>}
              </div>;
            })}</div>
            <div className={`mt-3 grid gap-2 border-t border-slate-100 pt-3 ${isApproached ? "grid-cols-2" : "grid-cols-1"}`}>
              <label className="block min-w-0"><span className="label">Approached?</span><select className="input w-full min-w-0" value={row.approachStatus} disabled={!canWrite || savingTracking} onChange={(event) => updateApproachStatus(row.id, event.target.value)}><option value="">Choose status</option>{row.approachStatus && !settings.approachOptions.includes(row.approachStatus) && <option value={row.approachStatus}>{row.approachStatus}</option>}{settings.approachOptions.map((option) => <option key={option}>{option}</option>)}</select></label>
              {isApproached && <div className="min-w-0"><label className="label" htmlFor={`approach-reason-${row.id}`}>Reason</label><select id={`approach-reason-${row.id}`} className="input w-full min-w-0" value={row.approachReason} disabled={!canWrite || savingTracking} onChange={(event) => updateApproachReason(row.id, event.target.value)}><option value="">Choose reason</option>{row.approachReason && !settings.approachReasonOptions.includes(row.approachReason) && <option value={row.approachReason}>{row.approachReason}</option>}{settings.approachReasonOptions.map((option) => <option key={option}>{option}</option>)}</select></div>}
              {isApproached && row.approachReason === "Other" && <div className="col-span-2 min-w-0"><OtherReasonInput value={row.approachReasonDetails} disabled={!canWrite || savingTracking} onSave={(value) => updateApproachReasonDetails(row.id, value)} /></div>}
            </div>
          </article>;
        })}</div>
        <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200 lg:block">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="w-[14%] px-2 py-3 sm:px-3">Student</th>{visibleQuarters.map((quarter) => <th key={quarter.key} className="w-[8.5%] px-1 py-2 sm:px-2"><span className="text-sm">{quarter.label} · {quarter.requirement}h</span><span className="mt-1 block text-xs font-normal normal-case tracking-normal text-slate-400">{quarter.monthLabel}</span></th>)}<th className="w-[8%] px-1 py-3 text-sm sm:px-2">Total / {annualRequirement}h</th><th className="w-[10%] px-1 py-3 text-sm sm:px-2">Access status</th><th className="w-[16%] px-1 py-3 text-sm sm:px-2">Approached?</th><th className="w-[16%] px-1 py-3 text-sm sm:px-2">Reason</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{filteredRows.map((row) => {
            const total = evaluatedQuarters.reduce((sum, quarter) => sum + row.quarters[quarter.key], 0);
            const meets = accessStatusFor(row);
            return <tr key={row.id}>
              <td className="px-2 py-3 sm:px-3"><div className="flex min-w-0 items-center gap-2"><StudentPhoto name={row.name} photoUrl={row.photoUrl} /><div className="min-w-0"><p className="break-words font-semibold text-slate-900">{row.name}</p><p className="text-xs text-slate-500">{row.className}</p><p className="text-[10px] text-slate-400">SIRN {row.registrationNumber || "—"}{admissionMonthYear(row.admissionDate) && ` · ${admissionMonthYear(row.admissionDate)}`}</p></div></div></td>
              {visibleQuarters.map((quarter) => {
                const meetsQuarter = row.quarters[quarter.key] >= quarter.requirement;
                return <td key={quarter.key} className="break-words px-1 py-3 sm:px-2"><span className={meetsQuarter ? "font-semibold text-emerald-700" : "text-slate-700"}>{formatHours(row.quarters[quarter.key])}</span><span className="text-slate-400"> / {quarter.requirement}h</span></td>;
              })}
              <td className="break-words px-1 py-3 font-semibold text-slate-800 sm:px-2">{formatHours(total)} <span className="font-normal text-slate-400">/ {annualRequirement}h</span></td>
              <td className="break-words px-1 py-3 sm:px-2"><span className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${meets ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{meets ? "Above access" : "Below access"}</span></td>
              <td className="px-1 py-3 sm:px-2"><select className="input w-full min-w-0 !px-2 !text-sm" value={row.approachStatus} disabled={!canWrite || savingTracking} onChange={(event) => updateApproachStatus(row.id, event.target.value)}><option value="">Choose status</option>{row.approachStatus && !settings.approachOptions.includes(row.approachStatus) && <option value={row.approachStatus}>{row.approachStatus}</option>}{settings.approachOptions.map((option) => <option key={option}>{option}</option>)}</select></td>
              <td className="px-1 py-3 sm:px-2">{row.approachStatus && !/^(not |no\b)/i.test(row.approachStatus.trim()) ? <><select className="input w-full min-w-0 !px-2 !text-sm" value={row.approachReason} disabled={!canWrite || savingTracking} aria-label={`Reason for ${row.name}`} onChange={(event) => updateApproachReason(row.id, event.target.value)}><option value="">Choose reason</option>{row.approachReason && !settings.approachReasonOptions.includes(row.approachReason) && <option value={row.approachReason}>{row.approachReason}</option>}{settings.approachReasonOptions.map((option) => <option key={option}>{option}</option>)}</select>{row.approachReason === "Other" && <OtherReasonInput value={row.approachReasonDetails} disabled={!canWrite || savingTracking} onSave={(value) => updateApproachReasonDetails(row.id, value)} />} </> : <span className="text-slate-300">—</span>}</td>
            </tr>;
      })}</tbody>
        </table>
      </div>
      </> : <p className="py-10 text-center text-sm text-slate-500">{rows.length ? "No students found for this class." : "No active students found."}</p>}
      {canWrite && <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4"><span className="text-sm text-slate-500">{Object.keys(trackingDrafts).length ? `${Object.keys(trackingDrafts).length} student change${Object.keys(trackingDrafts).length === 1 ? "" : "s"} not saved` : "No unsaved changes"}</span><button type="button" className="btn-primary" disabled={savingTracking || !Object.keys(trackingDrafts).length} onClick={() => void saveTrackingChanges()}>{savingTracking ? "Saving..." : "Save Changes"}</button></div>}
      <p className="mt-4 text-xs text-slate-500">Attendance hours include Present records only. Current quarter totals update as attendance is saved.</p>
    </section>
    {canWrite && <div className="fixed inset-x-3 bottom-[5rem] z-40 lg:hidden"><button type="button" className="btn-primary w-full shadow-lg" disabled={savingTracking || !Object.keys(trackingDrafts).length} onClick={() => void saveTrackingChanges()}>{savingTracking ? "Saving..." : "Save Changes"}</button></div>}
  </AppShell>;
}

