"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Download, Pencil, Users, X } from "lucide-react";
import { pakistanToday } from "@/lib/pakistan-time";
import { MisMonthlyAttendanceEntry, subscribeLibraryStudents, subscribeMisAttendanceHistoryRange, subscribeMisMonthlyAttendanceRange, updateMisMonthlyAttendanceHours } from "@/lib/realtime-data";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import { AccessTabs } from "@/components/access-tabs";
import { StudentPhoto } from "@/components/student-photo";
import { StudentAdmission } from "@/lib/data";
import { hasPortfolioWriteAccess, useCurrentPerson } from "@/lib/use-current-person";

type AttendancePeriod = "Day" | "Week" | "Month";
type AttendanceRecord = { studentId: string; studentName?: string; className: string; status: "Present" | "Absent" | "Not marked"; hour?: number; sessionId?: string; sessionName?: string; durationHours?: number; updatedAt?: number };
type RegisterRow = { studentId: string; studentName: string; registrationNumber?: string; admissionDate?: string; className: string; photoUrl?: string; attendance: Record<string, AttendanceRecord["status"]> };
type MonthlyHoursRow = MisMonthlyAttendanceEntry & { photoUrl?: string; admissionDate?: string };

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

function admissionMonthYear(value?: string) {
  if (!value) return "";
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(date);
}

function RegisterStatus({ status }: { status?: AttendanceRecord["status"] }) {
  const value = status === "Present" ? "Present" : "Absent";
  const Icon = value === "Present" ? Check : X;
  const color = value === "Present" ? "text-emerald-700" : "text-rose-700";
  return <span title={value} aria-label={value} className={`inline-flex items-center justify-center ${color}`}><Icon size={15} /></span>;
}

function AttendanceRegister({ dates, rows, period, subjectsByDate, durationByClassDate }: { dates: string[]; rows: RegisterRow[]; period: AttendancePeriod; subjectsByDate: Record<string, { name: string; durationHours: number }[]>; durationByClassDate: Record<string, number> }) {
  const compactDay = period === "Day";
  const hoursForRow = (row: RegisterRow) => dates.reduce((hours, day) => hours + (row.attendance[day] === "Present" ? durationByClassDate[`${day}:${row.className}`] || 0 : 0), 0);
  const presentForRow = (row: RegisterRow) => dates.filter((day) => row.attendance[day] === "Present").length;
  const totalPresent = rows.reduce((sum, row) => sum + presentForRow(row), 0);
  const totalAbsent = rows.length * dates.length - totalPresent;
  const dailyHours = dates.map((day) => rows.reduce((hours, row) => hours + (row.attendance[day] === "Present" ? durationByClassDate[`${day}:${row.className}`] || 0 : 0), 0));
  const overallHours = rows.reduce((hours, row) => hours + hoursForRow(row), 0);
  const formatHours = (hours: number) => `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
  return <>
    <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
      <table className={`w-full border-collapse text-center text-xs ${compactDay ? "table-fixed" : "min-w-max"}`}>
        {compactDay && <colgroup><col className="w-[44%]" /><col className="w-[20%]" /><col className="w-[18%]" /><col className="w-[18%]" /></colgroup>}
        <thead className="bg-slate-50 text-slate-600"><tr><th className="sticky left-0 z-10 min-w-[9rem] border-b border-r border-slate-200 bg-slate-50 px-2 py-2 text-left sm:min-w-56 sm:px-3">Student</th>{dates.map((day) => { const subjects = subjectsByDate[day] || []; const subjectLabel = subjects.map((subject) => `${subject.name} · ${subject.durationHours}h`).join(", "); return <th key={day} title={`${new Intl.DateTimeFormat("en-PK", { weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(new Date(`${day}T12:00:00`))}${subjectLabel ? ` · ${subjectLabel}` : ""}`} className={`border-b border-slate-200 py-2 ${compactDay ? "min-w-8 px-1" : "min-w-10 px-1"}`}><span className="block font-bold">{Number(day.slice(-2))}</span><span className="block text-[9px] font-normal">{new Intl.DateTimeFormat("en", { weekday: "short" }).format(new Date(`${day}T12:00:00`))}</span>{subjectLabel && <span className="mx-auto mt-0.5 block max-w-full truncate text-[8px] font-semibold text-primary" title={subjectLabel}>{subjectLabel}</span>}</th>; })}<th className="min-w-12 border-b border-l border-slate-200 bg-slate-50 px-1 py-2 text-slate-600">P / A</th><th className={`border-b border-l border-slate-200 bg-blue-50 py-2 text-blue-800 ${compactDay ? "min-w-12 px-1" : "min-w-16 px-2"}`}>Hours</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{rows.map((row) => { const present = presentForRow(row); const absent = dates.length - present; return <tr key={row.studentId}><th className="sticky left-0 z-[1] min-w-[9rem] border-r border-slate-100 bg-white px-2 py-2 text-left sm:min-w-56 sm:px-3"><div className="flex min-w-0 items-center gap-2"><StudentPhoto name={row.studentName} photoUrl={row.photoUrl} /><div className="min-w-0"><span className="block truncate text-xs font-semibold text-slate-800 sm:hidden">{firstName(row.studentName)}</span><span className="hidden truncate text-xs font-semibold text-slate-800 sm:block">{row.studentName}</span><span className="block text-[10px] font-normal text-slate-500">{row.className}</span><span className="block truncate text-[9px] font-normal text-slate-400">SIRN {row.registrationNumber || "—"}{admissionMonthYear(row.admissionDate) && ` · ${admissionMonthYear(row.admissionDate)}`}</span></div></div></th>{dates.map((day) => <td key={day} className="border-slate-100 px-1 py-2"><RegisterStatus status={row.attendance[day]} /></td>)}<td className="border-l border-slate-100 px-1 py-2 font-semibold"><span className="text-emerald-700">{present}</span><span className="px-0.5 text-slate-400">/</span><span className="text-rose-700">{absent}</span></td><td className={`border-l border-slate-100 bg-blue-50/50 py-2 font-semibold text-blue-800 ${compactDay ? "px-1" : "px-2"}`}>{formatHours(hoursForRow(row))}</td></tr>; })}
          <tr className="bg-slate-50 font-bold"><th className="sticky left-0 z-[1] min-w-[9rem] border-r border-t border-slate-200 bg-slate-50 px-2 py-2 text-left text-slate-800 sm:min-w-56 sm:px-3">Total</th>{dailyHours.map((hours, index) => <td key={dates[index]} className="border-t border-slate-200 px-1 py-2 text-blue-800">{formatHours(hours)}</td>)}<td className="border-l border-t border-slate-200 px-1 py-2"><span className="text-emerald-700">{totalPresent}</span><span className="px-0.5 text-slate-400">/</span><span className="text-rose-700">{totalAbsent}</span></td><td className="border-l border-t border-slate-200 bg-blue-50 px-2 py-2 text-blue-800">{formatHours(overallHours)}</td></tr>
        </tbody>
      </table>
    </div>
  </>;
}

export function AccessAttendanceReport() {
  const { person } = useCurrentPerson();
  const canEditMonthly = hasPortfolioWriteAccess(person, "mis");
  const [history, setHistory] = useState<Record<string, Record<string, AttendanceRecord>>>({});
  const [monthlyHistory, setMonthlyHistory] = useState<Record<string, Record<string, MisMonthlyAttendanceEntry>>>({});
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [date, setDate] = useState(pakistanToday);
  const [className, setClassName] = useState("All classes");
  const [statusFilter, setStatusFilter] = useState<"All" | "Present" | "Absent">("All");
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<AttendancePeriod>("Day");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingMonthlyHours, setEditingMonthlyHours] = useState<{ studentId: string; studentName: string; hours: string } | null>(null);
  const [savingMonthlyHours, setSavingMonthlyHours] = useState(false);

  useEffect(() => subscribeLibraryStudents(setStudents, (message) => setError(message)), []);

  const searchTerm = search.trim().toLocaleLowerCase();
  const studentsById = useMemo(() => new Map(students.map((student) => [student.id.trim().toLocaleLowerCase(), student])), [students]);
  const classes = useMemo(() => Array.from(new Set([
    ...students.map((student) => student.recClass.trim()),
    ...Object.values(history).flatMap((day) => Object.values(day).map((entry) => entry.className)),
  ].filter(Boolean))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), [history, students]);
  const dateKeys = useMemo(() => {
    const anchor = new Date(`${date}T12:00:00`);
    let start = new Date(anchor);
    let end = new Date(anchor);
    if (period === "Week") {
      const offset = (anchor.getDay() + 6) % 7;
      start.setDate(anchor.getDate() - offset);
      end = new Date(start);
      end.setDate(start.getDate() + 6);
    } else if (period === "Month") {
      start = new Date(anchor.getFullYear(), anchor.getMonth(), 1, 12);
      end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0, 12);
    }
    const keys: string[] = [];
    const cursor = new Date(start);
    while (cursor <= end) {
      keys.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`);
      cursor.setDate(cursor.getDate() + 1);
    }
    return keys;
  }, [date, period]);
  useEffect(() => {
    if (!dateKeys.length) return;
    setHistory({});
    setLoading(true);
    return subscribeMisAttendanceHistoryRange(dateKeys[0], dateKeys[dateKeys.length - 1], (value) => {
      setHistory(value);
      setLoading(false);
    }, (message) => {
      setError(message);
      setLoading(false);
    });
  }, [dateKeys]);
  const selectedMonth = date.slice(0, 7);
  useEffect(() => {
    if (period !== "Month") {
      setMonthlyHistory({});
      return;
    }
    setMonthlyHistory({});
    return subscribeMisMonthlyAttendanceRange(selectedMonth, selectedMonth, setMonthlyHistory, (message) => setError(message));
  }, [period, selectedMonth]);
  const historyByDay = useMemo(() => {
    return dateKeys
      .filter((day) => Boolean(history[day]))
      .map((day) => [day, history[day]] as const)
      .map(([day, data]) => {
        const latestByStudent = new Map<string, AttendanceRecord>();
        Object.values(data).forEach((entry) => {
          if (className !== "All classes" && entry.className !== className) return;
          if (searchTerm) {
            const student = studentsById.get(entry.studentId.trim().toLocaleLowerCase());
            const fullName = student ? [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ") : "";
            const searchable = [entry.studentName, entry.studentId, entry.className, student?.registrationNumber, fullName].join(" ").toLocaleLowerCase();
            if (!searchable.includes(searchTerm)) return;
          }
          const existing = latestByStudent.get(entry.studentId);
          if (!existing || (Number(entry.updatedAt) || 0) >= (Number(existing.updatedAt) || 0)) latestByStudent.set(entry.studentId, entry);
        });
        const rows = Array.from(latestByStudent.values()).filter((entry) => statusFilter === "All" || entry.status === statusFilter);
        const summary = rows.reduce((total, entry) => { if (entry.status === "Present" || entry.status === "Absent") total[entry.status] += 1; return total; }, { Present: 0, Absent: 0 });
        return { day, rows: rows.sort((a, b) => (a.studentName || a.studentId).localeCompare(b.studentName || b.studentId)), summary };
      })
      .filter((item) => item.rows.length > 0)
      .sort((a, b) => b.day.localeCompare(a.day));
  }, [history, dateKeys, className, statusFilter, searchTerm, studentsById]);
  const registerDates = useMemo(() => dateKeys.filter((day) => Object.values(history[day] || {}).some((entry) => className === "All classes" || entry.className === className)), [dateKeys, history, className]);
  const registerRows = useMemo(() => {
    const byStudent = new Map<string, RegisterRow>();
    registerDates.forEach((day) => {
      const latestByStudent = new Map<string, AttendanceRecord>();
      Object.values(history[day] || {}).forEach((entry) => {
        if (className !== "All classes" && entry.className !== className) return;
        const existing = latestByStudent.get(entry.studentId);
        if (!existing || (Number(entry.updatedAt) || 0) >= (Number(existing.updatedAt) || 0)) latestByStudent.set(entry.studentId, entry);
      });
      latestByStudent.forEach((entry) => {
      const student = studentsById.get(entry.studentId.trim().toLocaleLowerCase());
      const admissionName = student ? [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ").trim() : "";
      const savedName = entry.studentName?.trim();
      const studentName = admissionName || (savedName && savedName !== entry.studentId ? savedName : "") || entry.studentId;
      const row = byStudent.get(entry.studentId) || { studentId: entry.studentId, studentName, registrationNumber: student?.registrationNumber || "", admissionDate: student?.admissionDate, className: entry.className, photoUrl: student?.profilePhotoUrl, attendance: {} };
      row.attendance[day] = entry.status;
      row.studentName = studentName;
      row.registrationNumber = student?.registrationNumber || row.registrationNumber;
      row.admissionDate = student?.admissionDate || row.admissionDate;
      row.photoUrl = student?.profilePhotoUrl || row.photoUrl;
      byStudent.set(entry.studentId, row);
      });
    });
    return Array.from(byStudent.values()).sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }) || a.studentName.localeCompare(b.studentName));
  }, [history, registerDates, className, studentsById]);
  const filteredRegisterRows = useMemo(() => registerRows.filter((row) =>
    (statusFilter === "All" || registerDates.some((day) => row.attendance[day] === statusFilter))
    && (!searchTerm || [row.studentName, row.registrationNumber, row.studentId, row.className].join(" ").toLocaleLowerCase().includes(searchTerm))), [registerRows, registerDates, statusFilter, searchTerm]);
  const subjectsByDate = useMemo(() => Object.fromEntries(dateKeys.map((day) => {
    const subjects = new Map<string, number>();
    Object.values(history[day] || {}).forEach((entry) => {
      if (className !== "All classes" && entry.className !== className) return;
      const id = entry.sessionId || (entry.sessionName?.toLowerCase().includes("curriculum") ? "2" : "1");
      const name = entry.sessionName || (id === "2" ? "Curriculum" : "S.F.C");
      const duration = Number(entry.durationHours) || (id === "2" ? 2.5 : 2);
      subjects.set(name, Math.max(subjects.get(name) || 0, duration));
    });
    return [day, Array.from(subjects, ([name, durationHours]) => ({ name, durationHours }))];
  })), [dateKeys, history, className]);
  const durationByClassDate = useMemo(() => {
    const durations: Record<string, number> = {};
    dateKeys.forEach((day) => {
      const latestByClass = new Map<string, AttendanceRecord>();
      Object.values(history[day] || {}).forEach((entry) => {
        if (className !== "All classes" && entry.className !== className) return;
        const existing = latestByClass.get(entry.className);
        if (!existing || (Number(entry.updatedAt) || 0) >= (Number(existing.updatedAt) || 0)) latestByClass.set(entry.className, entry);
      });
      latestByClass.forEach((entry, recordClass) => {
        const id = entry.sessionId || (entry.sessionName?.toLowerCase().includes("curriculum") ? "2" : "1");
        durations[`${day}:${recordClass}`] = Number(entry.durationHours) || (id === "2" ? 2.5 : 2);
      });
    });
    return durations;
  }, [dateKeys, history, className]);
  const subjectHours = useMemo(() => {
    const hoursByClassDay = new Map<string, { duration: number; updatedAt: number }>();
    dateKeys.forEach((day) => Object.values(history[day] || {}).forEach((entry) => {
      if (className !== "All classes" && entry.className !== className) return;
      const sessionId = entry.sessionId || (entry.sessionName?.toLowerCase().includes("curriculum") ? "2" : "1");
      const duration = Number(entry.durationHours) || (sessionId === "2" ? 2.5 : 2);
      const key = `${day}:${entry.className}`;
      const updatedAt = Number(entry.updatedAt) || 0;
      const current = hoursByClassDay.get(key);
      if (!current || updatedAt >= current.updatedAt) hoursByClassDay.set(key, { duration, updatedAt });
    }));
    return Array.from(hoursByClassDay.values()).reduce((sum, item) => sum + item.duration, 0);
  }, [history, dateKeys, className]);
  const totals = useMemo(() => registerRows.reduce((total, row) => {
    registerDates.forEach((day) => {
      if (row.attendance[day] === "Present") total.Present += 1;
      else total.Absent += 1;
    });
    return total;
  }, { Present: 0, Absent: 0 }), [registerRows, registerDates]);
  const monthlyRows = useMemo(() => {
    return Object.values(monthlyHistory[selectedMonth] || {})
      .filter((entry) => className === "All classes" || entry.className === className)
      .map((entry) => {
        const student = studentsById.get(entry.studentId.trim().toLocaleLowerCase());
        return { ...entry, registrationNumber: entry.registrationNumber || student?.registrationNumber || "", admissionDate: student?.admissionDate, photoUrl: student?.profilePhotoUrl };
      })
      .filter((entry) => !searchTerm || [entry.studentName, entry.registrationNumber, entry.className].join(" ").toLocaleLowerCase().includes(searchTerm))
      .sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }) || a.studentName.localeCompare(b.studentName));
  }, [className, monthlyHistory, selectedMonth, studentsById, searchTerm]);
  const monthlyHoursTotal = monthlyRows.reduce((sum, row) => sum + (Number(row.hours) || 0), 0);
  async function saveEditedMonthlyHours() {
    if (!editingMonthlyHours) return;
    const hours = Number(editingMonthlyHours.hours);
    if (!Number.isFinite(hours) || hours < 0) {
      setError("Enter a valid non-negative hours amount.");
      return;
    }
    setSavingMonthlyHours(true);
    setError("");
    try {
      await updateMisMonthlyAttendanceHours(selectedMonth, editingMonthlyHours.studentId, hours);
      setEditingMonthlyHours(null);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to update monthly attendance hours.");
    } finally {
      setSavingMonthlyHours(false);
    }
  }
  function exportAttendanceReport() {
    const escapeCsv = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    if (period === "Month" && monthlyRows.length) {
      const csv = [["SIRN", "Student", "Class", `Uploaded hours (${selectedMonth})`], ...monthlyRows.map((row) => [row.registrationNumber, row.studentName, row.className, `${row.hours}h`])]
        .map((row) => row.map(escapeCsv).join(",")).join("\r\n");
      const file = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `monthly-attendance-hours-${className === "All classes" ? "all-classes" : className.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${selectedMonth}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    const dateHeaders = registerDates.map((day) => {
      const subjects = (subjectsByDate[day] || []).map((subject) => `${subject.name} ${subject.durationHours}h`).join("; ");
      return subjects ? `${day} (${subjects})` : day;
    });
    const exportRows = filteredRegisterRows.map((row) => {
      const present = registerDates.filter((day) => row.attendance[day] === "Present").length;
      const absent = registerDates.length - present;
      const hours = registerDates.reduce((sum, day) => sum + (row.attendance[day] === "Present" ? durationByClassDate[`${day}:${row.className}`] || 0 : 0), 0);
      const dailyHours = registerDates.map((day) => {
        const value = row.attendance[day] === "Present" ? durationByClassDate[`${day}:${row.className}`] || 0 : 0;
        return `${Number.isInteger(value) ? value : value.toFixed(1)}h`;
      });
      return [row.studentName, row.registrationNumber || "", row.className, ...dailyHours, present, absent, `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`];
    });
    const csv = [["Student", "Student registration number", "Class", ...dateHeaders, "Present", "Absent", "Subject hours"], ...exportRows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\r\n");
    const file = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    const safeClass = className.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "all-classes";
    link.href = url;
    const periodDate = period === "Month" ? date.slice(0, 7) : date;
    link.download = `attendance-${period.toLowerCase()}-${safeClass}-${periodDate}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <AppShell>
      <PageHeader title="Attendance Overview" subtitle="View student attendance by class, subject, day, week, and month." />
    <AccessTabs activeTab="attendance" />
    <section className="card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_auto] lg:items-end sm:p-5">
      <label><span className="label">Choose a date</span><input className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <label><span className="label">Class</span><select className="input" value={className} onChange={(event) => setClassName(event.target.value)}><option>All classes</option>{classes.map((name) => <option key={name}>{name}</option>)}</select></label>
      <label><span className="label">Attendance status</span><select className="input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "All" | "Present" | "Absent")}><option value="All">All statuses</option><option value="Present">Present</option><option value="Absent">Absent</option></select></label>
      <label><span className="label">Search students</span><input className="input" type="search" placeholder="Name or SIRN" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <div className="flex items-center gap-2 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800"><Users size={17} />{historyByDay.reduce((sum, item) => sum + item.rows.length, 0)} records</div>
    </section>
    <section className="card mt-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-lg font-bold text-slate-900">Attendance summary</h2><p className="mt-1 text-sm text-slate-500">Choose a period to review saved records.</p></div>
        <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={exportAttendanceReport} disabled={!filteredRegisterRows.length && !(period === "Month" && monthlyRows.length)} className="btn-secondary !px-3 !py-2 text-xs"><Download size={14} />Export report</button><div className="inline-flex rounded-xl bg-slate-100 p-1" aria-label="Attendance reporting period">{(["Day", "Week", "Month"] as AttendancePeriod[]).map((item) => <button type="button" key={item} aria-pressed={period === item} onClick={() => setPeriod(item)} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${period === item ? "bg-white text-primary shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{item}</button>)}</div></div>
      </div>
      <div className={`mt-4 grid gap-2 ${period === "Month" && monthlyRows.length ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
        <div className="rounded-xl bg-emerald-50 p-3 text-center"><p className="text-xl font-bold text-emerald-700">{totals.Present}</p><p className="text-[11px] font-semibold text-emerald-700">Present</p></div>
        <div className="rounded-xl bg-rose-50 p-3 text-center"><p className="text-xl font-bold text-rose-700">{totals.Absent}</p><p className="text-[11px] font-semibold text-rose-700">Absent</p></div>
        <div className="rounded-xl bg-blue-50 p-3 text-center"><p className="text-xl font-bold text-blue-700">{Number.isInteger(subjectHours) ? subjectHours : subjectHours.toFixed(1)}</p><p className="text-[11px] font-semibold text-blue-700">Subject hours</p></div>
        {period === "Month" && monthlyRows.length > 0 && <div className="rounded-xl bg-violet-50 p-3 text-center"><p className="text-xl font-bold text-violet-700">{Number.isInteger(monthlyHoursTotal) ? monthlyHoursTotal : monthlyHoursTotal.toFixed(1)}h</p><p className="text-[11px] font-semibold text-violet-700">Uploaded monthly hours</p></div>}
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {period === "Month" && monthlyRows.length > 0 && <section className="mt-4 overflow-hidden rounded-xl border border-violet-200">
        <header className="bg-violet-50 px-4 py-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><h3 className="font-bold text-violet-950">Uploaded hours · {new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(new Date(`${selectedMonth}-01T12:00:00`))}</h3><p className="mt-0.5 break-words text-xs leading-5 text-violet-800">Hours from the approved monthly upload. These do not create daily Present/Absent marks.</p></div>
            <span className="inline-flex w-fit shrink-0 rounded-full bg-white px-3 py-1 text-sm font-bold text-violet-800">{monthlyRows.length} students · {Number.isInteger(monthlyHoursTotal) ? monthlyHoursTotal : monthlyHoursTotal.toFixed(1)}h</span>
          </div>
        </header>
        <div className="divide-y divide-slate-100 sm:hidden">{monthlyRows.map((row) => <div key={row.studentId} className="flex min-w-0 items-center gap-3 px-3 py-3">
          <StudentPhoto name={row.studentName} photoUrl={row.photoUrl}/>
          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-900">{row.studentName}</p><p className="truncate text-xs text-slate-500">SIRN {row.registrationNumber || "—"}{admissionMonthYear(row.admissionDate) && ` · ${admissionMonthYear(row.admissionDate)}`} · {row.className}</p></div>
          <span className="shrink-0 text-sm font-bold text-violet-800">{Number.isInteger(row.hours) ? row.hours : row.hours.toFixed(1)}h</span>
          {canEditMonthly && <button type="button" className="btn-secondary !px-2 !py-2" aria-label={`Edit uploaded hours for ${row.studentName}`} title="Edit hours" onClick={() => setEditingMonthlyHours({ studentId: row.studentId, studentName: row.studentName, hours: String(row.hours) })}><Pencil size={14}/></button>}
        </div>)}</div>
        <div className="relative hidden max-h-[70vh] min-h-[24rem] overflow-auto sm:block"><table className="w-full text-left text-sm"><thead className="sticky top-0 z-30 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="sticky top-0 z-30 bg-slate-50 px-3 py-3">Student</th><th className="sticky top-0 z-30 bg-slate-50 px-3 py-3">SIRN · Admission</th><th className="sticky top-0 z-30 bg-slate-50 px-3 py-3">Class</th><th className="sticky top-0 z-30 bg-slate-50 px-3 py-3 text-right">Hours</th>{canEditMonthly && <th className="sticky top-0 z-30 bg-slate-50 px-3 py-3 text-right">Action</th>}</tr></thead><tbody className="divide-y divide-slate-100">{monthlyRows.map((row) => <tr key={row.studentId}><td className="px-3 py-3"><div className="flex min-w-0 items-center gap-2"><StudentPhoto name={row.studentName} photoUrl={row.photoUrl}/><span className="truncate font-medium text-slate-900">{row.studentName}</span></div></td><td className="px-3 py-3 text-slate-600">{row.registrationNumber || "—"}{admissionMonthYear(row.admissionDate) && ` · ${admissionMonthYear(row.admissionDate)}`}</td><td className="px-3 py-3 text-slate-600">{row.className}</td><td className="px-3 py-3 text-right font-bold text-violet-800">{Number.isInteger(row.hours) ? row.hours : row.hours.toFixed(1)}h</td>{canEditMonthly && <td className="px-3 py-2 text-right"><button type="button" className="btn-secondary !px-3 !py-2 text-xs" onClick={() => setEditingMonthlyHours({ studentId: row.studentId, studentName: row.studentName, hours: String(row.hours) })}><Pencil size={13}/>Edit</button></td>}</tr>)}</tbody><tfoot className="sticky bottom-0 z-20 bg-slate-50 font-bold"><tr><td className="px-3 py-3" colSpan={3}>Total uploaded hours</td><td className="px-3 py-3 text-right text-violet-800">{Number.isInteger(monthlyHoursTotal) ? monthlyHoursTotal : monthlyHoursTotal.toFixed(1)}h</td>{canEditMonthly && <td />}</tr></tfoot></table></div>
      </section>}
      {loading ? <p className="py-8 text-center text-sm text-slate-400">Loading attendance history...</p> : filteredRegisterRows.length ? <><div className="mt-4 flex flex-wrap gap-3 text-xs font-medium text-slate-600"><span className="inline-flex items-center gap-1"><Check size={14} className="text-emerald-700" />Present</span><span className="inline-flex items-center gap-1"><X size={14} className="text-rose-700" />Absent</span></div><AttendanceRegister dates={registerDates} rows={filteredRegisterRows} period={period} subjectsByDate={subjectsByDate} durationByClassDate={durationByClassDate} /></> : registerRows.length ? <p className="py-8 text-center text-sm text-slate-500">No attendance records match your filters.</p> : monthlyRows.length && period === "Month" ? <p className="py-5 text-center text-sm text-slate-500">No daily Present/Absent marks are saved for this month. Uploaded monthly hours are shown above.</p> : <p className="py-8 text-center text-sm text-slate-500">No attendance saved for this {period.toLowerCase()}.</p>}
    </section>
    {editingMonthlyHours && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !savingMonthlyHours) setEditingMonthlyHours(null); }}><section role="dialog" aria-modal="true" aria-labelledby="edit-monthly-hours-title" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"><h2 id="edit-monthly-hours-title" className="text-lg font-bold text-slate-900">Edit monthly hours</h2><p className="mt-1 text-sm text-slate-600">{editingMonthlyHours.studentName} · {new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(new Date(`${selectedMonth}-01T12:00:00`))}</p><label className="mt-4 block"><span className="label">Hours</span><input autoFocus className="input" type="number" min="0" step="0.1" value={editingMonthlyHours.hours} disabled={savingMonthlyHours} onChange={(event) => setEditingMonthlyHours((current) => current ? { ...current, hours: event.target.value } : current)} /></label>{error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" className="btn-secondary" disabled={savingMonthlyHours} onClick={() => { setEditingMonthlyHours(null); setError(""); }}>Cancel</button><button type="button" className="btn-primary" disabled={savingMonthlyHours || editingMonthlyHours.hours.trim() === "" || !Number.isFinite(Number(editingMonthlyHours.hours)) || Number(editingMonthlyHours.hours) < 0} onClick={() => void saveEditedMonthlyHours()}>{savingMonthlyHours ? "Saving..." : "Save hours"}</button></div></section></div>}
  </AppShell>;
}
