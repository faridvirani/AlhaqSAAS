"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Users } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { AccessTabs } from "@/components/access-tabs";
import { Empty, PageHeader } from "@/components/ui";
import { HrRecord } from "@/lib/data";
import { subscribeStaffDirectory, subscribeMisStaffAttendanceRange } from "@/lib/realtime-data";
import { hasPortfolioAccess, useCurrentPerson } from "@/lib/use-current-person";
import { pakistanToday } from "@/lib/pakistan-time";
import { SecureImage } from "@/components/secure-image";

type TeacherTotal = { id: string; name: string; category: string; photoUrl?: string; present: number; absent: number };
const isTeacher = (value: string) => value.split(",").some((item) => item.trim().toLowerCase() === "teacher");
const nameOf = (teacher: HrRecord) => [teacher.firstName, teacher.fatherName, teacher.surname].filter(Boolean).join(" ") || "Unnamed teacher";

function monthBounds(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(year, monthNumber, 0).getDate();
  return { start: `${month}-01`, end: `${month}-${String(lastDay).padStart(2, "0")}` };
}

export function AccessTeacherAttendance() {
  const { person, loading: permissionLoading } = useCurrentPerson();
  const canView = hasPortfolioAccess(person, "access");
  const [month, setMonth] = useState(pakistanToday().slice(0, 7));
  const [teachers, setTeachers] = useState<HrRecord[]>([]);
  const [history, setHistory] = useState<Record<string, Record<string, { personId: string; personName: string; category: string; status: "Present" | "Absent" }>>>({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!canView) return;
    return subscribeStaffDirectory((records) => setTeachers(records.filter((record) => record.active && isTeacher(record.category))), setError);
  }, [canView]);

  useEffect(() => {
    if (!canView) return;
    const { start, end } = monthBounds(month);
    setLoading(true);
    return subscribeMisStaffAttendanceRange(start, end, (records) => {
      setHistory(records);
      setLoading(false);
    }, (message) => {
      setError(message);
      setLoading(false);
    });
  }, [canView, month]);

  const teacherTotals = useMemo(() => {
    const totals = new Map<string, TeacherTotal>();
    teachers.forEach((teacher) => totals.set(teacher.id, { id: teacher.id, name: nameOf(teacher), category: teacher.category, photoUrl: teacher.photoUrl, present: 0, absent: 0 }));
    Object.values(history).forEach((entries) => Object.entries(entries).forEach(([id, entry]) => {
      if (!isTeacher(entry.category)) return;
      const total = totals.get(id) || { id, name: entry.personName || "Former teacher", category: entry.category, present: 0, absent: 0 };
      if (entry.status === "Present") total.present += 1;
      else if (entry.status === "Absent") total.absent += 1;
      totals.set(id, total);
    }));
    const query = search.trim().toLowerCase();
    return [...totals.values()]
      .filter((teacher) => `${teacher.name} ${teacher.category}`.toLowerCase().includes(query))
      .sort((left, right) => (right.present + right.absent) - (left.present + left.absent) || left.name.localeCompare(right.name, undefined, { sensitivity: "base" }));
  }, [history, search, teachers]);
  const totalPresent = teacherTotals.reduce((sum, teacher) => sum + teacher.present, 0);
  const totalAbsent = teacherTotals.reduce((sum, teacher) => sum + teacher.absent, 0);
  const totalMarked = totalPresent + totalAbsent;

  if (permissionLoading) return <AppShell><PageHeader title="Teacher Attendance Total" subtitle="Monthly attendance totals for teachers." /><p className="text-sm text-slate-500">Checking Access permission...</p></AppShell>;
  if (!canView) return <AppShell><PageHeader title="Teacher Attendance Total" subtitle="Monthly attendance totals for teachers." /><AccessTabs activeTab="teacher-attendance" /><section className="card p-6 text-sm text-slate-600">Access portfolio permission is required to view teacher attendance totals.</section></AppShell>;

  return <AppShell>
    <PageHeader title="Teacher Attendance Total" subtitle="Monthly attendance totals for teachers." />
    <AccessTabs activeTab="teacher-attendance" />
    <section className="card overflow-hidden">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 p-4 sm:p-5">
        <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><Users size={19} /></span><div><h2 className="font-bold text-slate-900">Teacher attendance totals</h2><p className="text-xs text-slate-500">Present and absent days for the selected month.</p></div></div>
        <label><span className="label">Month</span><input type="month" className="input h-10 sm:w-48" value={month} onChange={(event) => setMonth(event.target.value)} aria-label="Attendance month" /></label>
      </header>
      <div className="grid grid-cols-3 gap-2 border-b border-slate-100 p-4 sm:gap-3">
        <div className="rounded-xl bg-slate-50 p-3"><p className="text-lg font-bold text-slate-900">{teacherTotals.length}</p><p className="text-xs text-slate-500">Teachers</p></div>
        <div className="rounded-xl bg-emerald-50 p-3"><p className="text-lg font-bold text-emerald-700">{totalPresent}</p><p className="text-xs text-emerald-700">Present marks</p></div>
        <div className="rounded-xl bg-rose-50 p-3"><p className="text-lg font-bold text-rose-700">{totalAbsent}</p><p className="text-xs text-rose-700">Absent marks</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4"><label className="relative block w-full sm:max-w-sm"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input h-10 w-full pl-9" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search teachers..." aria-label="Search teachers" /></label><span className="text-xs text-slate-500">{totalMarked} total attendance marks</span></div>
      {error && <p role="alert" className="m-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {loading ? <p className="p-6 text-sm text-slate-500">Loading teacher attendance totals...</p> : teacherTotals.length ? <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Teacher</th><th className="px-4 py-3">Present</th><th className="px-4 py-3">Absent</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Attendance rate</th></tr></thead><tbody className="divide-y divide-slate-100">{teacherTotals.map((teacher) => {
        const total = teacher.present + teacher.absent;
        const rate = total ? Math.round((teacher.present / total) * 100) : 0;
        const initials = teacher.name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("") || "T";
        return <tr key={teacher.id} className="hover:bg-slate-50/70"><td className="px-4 py-3"><div className="flex items-center gap-3"><span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-blue-50 text-xs font-bold text-blue-700">{initials}{teacher.photoUrl && <SecureImage src={teacher.photoUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} />}</span><div><p className="font-semibold text-slate-900">{teacher.name}</p><p className="text-xs text-slate-500">Teacher</p></div></div></td><td className="px-4 py-3 font-semibold text-emerald-700">{teacher.present}</td><td className="px-4 py-3 font-semibold text-rose-700">{teacher.absent}</td><td className="px-4 py-3 font-semibold text-slate-800">{total}</td><td className="px-4 py-3"><div className="flex items-center gap-2"><div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${rate}%` }} /></div><span className="text-xs text-slate-600">{rate}%</span></div></td></tr>;
      })}</tbody></table></div> : <div className="p-6"><Empty text={search.trim() ? "No teachers match your search." : "No teachers found in Registration Data."} /></div>}
    </section>
  </AppShell>;
}
