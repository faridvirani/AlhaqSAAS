"use client";

import { useEffect, useMemo, useState } from "react";
import { School } from "lucide-react";
import { Person, StudentAdmission } from "@/lib/data";
import { getLatestMisAttendanceDate, MisAttendanceEntry, subscribeLibraryStudents, subscribeMisAttendanceHistoryRange } from "@/lib/realtime-data";
import { hasPortfolioAccess } from "@/lib/use-current-person";
import { pakistanToday } from "@/lib/pakistan-time";

function classOrder(name: string) {
  const normalized = name.trim().toLocaleUpperCase().replace(/[\s_-]/g, "");
  const ecdOrder: Record<string, number> = { IBT: 0, IBTEDA: 0, NURSERY: 1, KGI: 2, KG1: 2, KGII: 3, KG2: 3 };
  if (normalized in ecdOrder) return ecdOrder[normalized];
  const classNumber = normalized.match(/^CLASS(\d+)$/);
  if (classNumber) return 3 + Number(classNumber[1]);
  if (normalized === "HREI") return 14;
  if (normalized === "HREII") return 15;
  return 100;
}

export function DashboardClassAttendance({ person }: { person: Person | null }) {
  const canViewAccess = hasPortfolioAccess(person, "access");
  const canViewMis = hasPortfolioAccess(person, "mis");
  const canView = canViewAccess || canViewMis;
  const [date, setDate] = useState(pakistanToday);
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [history, setHistory] = useState<Record<string, Record<string, MisAttendanceEntry>>>({});
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [latestDateLoaded, setLatestDateLoaded] = useState(false);
  const [attendanceLoaded, setAttendanceLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!canView) return;
    let active = true;
    setLatestDateLoaded(false);
    getLatestMisAttendanceDate(pakistanToday()).then((latestDate) => {
      if (!active) return;
      setDate(latestDate || pakistanToday());
      setLatestDateLoaded(true);
    }).catch((reason) => {
      if (!active) return;
      setError(reason instanceof Error ? reason.message : "Unable to find the latest attendance date.");
      setLatestDateLoaded(true);
    });
    return () => { active = false; };
  }, [canView]);

  useEffect(() => {
    if (!canView) return;
    setStudentsLoaded(false);
    return subscribeLibraryStudents(
      (items) => {
        setStudents(items);
        setStudentsLoaded(true);
      },
      (message) => {
        setError(message);
        setStudentsLoaded(true);
      },
    );
  }, [canView]);

  useEffect(() => {
    if (!canView || !latestDateLoaded || !date) return;
    setAttendanceLoaded(false);
    return subscribeMisAttendanceHistoryRange(
      date,
      date,
      (value) => {
        setHistory(value);
        setAttendanceLoaded(true);
      },
      (message) => {
        setError(message);
        setAttendanceLoaded(true);
      },
    );
  }, [canView, date, latestDateLoaded]);

  const classRows = useMemo(() => {
    const byClass = new Map<string, { className: string; enrolled: number; present: number; absent: number }>();
    students.forEach((student) => {
      const className = student.recClass.trim();
      if (!className) return;
      const row = byClass.get(className) || { className, enrolled: 0, present: 0, absent: 0 };
      row.enrolled += 1;
      byClass.set(className, row);
    });

    const latestByStudent = new Map<string, MisAttendanceEntry>();
    Object.values(history[date] || {}).forEach((entry) => {
      const existing = latestByStudent.get(entry.studentId);
      if (!existing || (Number(entry.updatedAt) || 0) >= (Number(existing.updatedAt) || 0)) {
        latestByStudent.set(entry.studentId, entry);
      }
    });
    latestByStudent.forEach((entry) => {
      const className = entry.className.trim();
      if (!className) return;
      const row = byClass.get(className) || { className, enrolled: 0, present: 0, absent: 0 };
      if (entry.status === "Present") row.present += 1;
      if (entry.status === "Absent") row.absent += 1;
      byClass.set(className, row);
    });

    return [...byClass.values()].sort((a, b) => classOrder(a.className) - classOrder(b.className) || a.className.localeCompare(b.className, undefined, { numeric: true }));
  }, [students, history, date]);

  if (!canView) return null;

  const totalPresent = classRows.reduce((sum, row) => sum + row.present, 0);
  const maxPresent = Math.max(...classRows.map((row) => row.present), 1);
  const formatDate = (value: string) => new Intl.DateTimeFormat("en-PK", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date(`${value}T12:00:00`));
  const weekday = new Intl.DateTimeFormat("en-PK", { weekday: "long" }).format(new Date(`${date}T12:00:00`));

  return <section className="card mt-6 p-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><School size={19} /></span>
        <div>
          <h2 className="section-title">Class-wise Attendance</h2>
          <p className="mt-1 text-xs text-slate-500">Daily student attendance by class</p>
          <div className="mt-1 flex items-center gap-1 text-xs text-slate-500"><span>{weekday},</span><label><span className="sr-only">Choose a date</span><input className="border-0 bg-transparent p-0 text-xs text-slate-500 outline-none" type="date" value={date} onChange={(event) => setDate(event.target.value || pakistanToday())} /></label></div>
        </div>
      </div>
      <div className="text-right"><p className="text-2xl font-bold leading-none text-primary">{totalPresent}</p><p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Students present</p></div>
    </header>
    {error && <p role="alert" className="m-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Unable to load class attendance: {error}</p>}
    {!studentsLoaded || !latestDateLoaded || !attendanceLoaded ? <p className="py-8 text-center text-sm text-slate-500">Loading daily attendance...</p> : classRows.length ? <div className="mt-5">
      <div role="img" aria-label={`Daily attendance by class for ${formatDate(date)}. Bar heights show students present.`} className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-[repeat(15,minmax(0,1fr))]">
      {classRows.map((row) => {
        const marked = row.present + row.absent;
        const rate = marked ? Math.round((row.present / marked) * 100) : 0;
        const barHeight = row.present ? Math.max(Math.round((row.present / maxPresent) * 100), 8) : 2;
        return <div key={row.className} title={`${row.className}: ${row.present} present, ${row.absent} absent, ${row.enrolled} enrolled${marked ? `, ${rate}% attendance` : ", no marks saved"}`} className="min-w-0 text-center">
          <div className="flex h-20 items-end rounded-lg bg-slate-50 p-1 sm:h-28"><div className="w-full rounded-md bg-primary/80 transition-[height]" style={{ height: `${barHeight}%` }} /></div>
          <p className="mt-2 truncate text-[10px] font-semibold text-slate-500">{row.className}</p>
          <p className="mt-1 text-xs font-bold text-slate-900">{row.present}</p>
        </div>;
      })}
      </div>
    </div> : <p className="py-8 text-center text-sm text-slate-500">No classes found.</p>}
  </section>;
}
