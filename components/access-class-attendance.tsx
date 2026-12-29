"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Image as ImageIcon, School } from "lucide-react";
import { AccessTabs } from "@/components/access-tabs";
import { AppShell } from "@/components/sidebar";
import { Empty, PageHeader } from "@/components/ui";
import { StudentAdmission } from "@/lib/data";
import { pakistanToday } from "@/lib/pakistan-time";
import { MisAttendanceEntry, subscribeLibraryStudents, subscribeMisAttendanceHistoryRange } from "@/lib/realtime-data";
import { hasPortfolioAccess, useCurrentPerson } from "@/lib/use-current-person";

type Period = "Day" | "Week" | "Month";
type DailyAttendanceRate = { rate: number | null; present: number; absent: number };
type ClassTotal = { className: string; enrolled: number; present: number; absent: number; hours: number; subjects: string[]; dailyRates: DailyAttendanceRate[] };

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

function periodDates(date: string, period: Period) {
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
  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    dates.push(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-${String(cursor.getDate()).padStart(2, "0")}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}

function AttendanceRateCell({ period, dates, dailyRates, rate, markedCount }: { period: Period; dates: string[]; dailyRates: DailyAttendanceRate[]; rate: number; markedCount: number }) {
  const rateColor = (value: number) => value >= 75 ? "bg-emerald-500" : value >= 50 ? "bg-amber-500" : "bg-rose-500";
  const rateTextColor = (value: number) => value >= 75 ? "text-emerald-700" : value >= 50 ? "text-amber-700" : "text-rose-700";
  if (period !== "Day") return <div className="flex flex-wrap items-center gap-2" title={`Daily attendance rate across the selected ${period.toLowerCase()}`}>
    <div role="img" aria-label={`Daily attendance rates: ${dailyRates.map((value, index) => `${dates[index]} ${value.present} present${value.rate === null ? "" : `, ${value.rate}%`}`).join(", ")}`} className="flex h-10 min-w-[260px] flex-1 items-end gap-[2px] sm:min-w-[300px]">
      {dailyRates.map((value, index) => <span key={dates[index]} title={`${dates[index]}: ${value.present} present student${value.present === 1 ? "" : "s"}${value.rate === null ? "" : ` (${value.rate}%)`}`} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"><span className="h-3 whitespace-nowrap text-[7px] leading-3 text-slate-600">{value.present}</span><span className="flex h-7 w-full items-end"><span className={`block w-full rounded-t-sm ${value.rate === null ? "bg-slate-300" : rateColor(value.rate)}`} style={{ height: `${value.rate === null ? 10 : Math.max(value.rate, 8)}%` }} /></span></span>)}
    </div>
    <span className={`shrink-0 text-xs font-semibold ${markedCount ? rateTextColor(rate) : "text-slate-500"}`}>{markedCount ? `${rate}%` : "—"}</span>
  </div>;
  const colors = rate >= 75 ? { bar: "bg-emerald-500", text: "text-emerald-700" } : rate >= 50 ? { bar: "bg-amber-500", text: "text-amber-700" } : { bar: "bg-rose-500", text: "text-rose-700" };
  return <div className="flex items-center gap-2"><div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${markedCount ? colors.bar : "bg-slate-300"}`} style={{ width: `${rate}%` }} /></div><span className={`text-xs ${markedCount ? colors.text : "text-slate-500"}`}>{markedCount ? `${rate}%` : "—"}</span></div>;
}

export function AccessClassAttendance() {
  const { person, loading: permissionLoading } = useCurrentPerson();
  const canView = hasPortfolioAccess(person, "access");
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [history, setHistory] = useState<Record<string, Record<string, MisAttendanceEntry>>>({});
  const [date, setDate] = useState(pakistanToday);
  const [period, setPeriod] = useState<Period>("Day");
  const [search, setSearch] = useState("");
  const [loadedRange, setLoadedRange] = useState("");
  const [error, setError] = useState("");
  const dates = useMemo(() => periodDates(date, period), [date, period]);
  const rangeKey = `${dates[0] || ""}:${dates[dates.length - 1] || ""}`;
  const loading = loadedRange !== rangeKey;

  useEffect(() => {
    if (!canView) return;
    return subscribeLibraryStudents(setStudents, setError);
  }, [canView]);

  useEffect(() => {
    if (!canView || !dates.length) return;
    return subscribeMisAttendanceHistoryRange(dates[0], dates[dates.length - 1], (value) => {
      setHistory(value);
      setLoadedRange(rangeKey);
    }, (message) => {
      setError(message);
      setLoadedRange(rangeKey);
    });
  }, [canView, dates, rangeKey]);

  const classTotals = useMemo(() => {
    const byClass = new Map<string, ClassTotal>();
    const dailyMarksByDate: Map<string, { present: number; absent: number }>[] = [];
    students.forEach((student) => {
      if (student.status === "TC") return;
      const name = student.recClass.trim();
      if (name) {
        const current = byClass.get(name) || { className: name, enrolled: 0, present: 0, absent: 0, hours: 0, subjects: [], dailyRates: [] };
        current.enrolled += 1;
        byClass.set(name, current);
      }
    });

    dates.forEach((day) => {
      const dailyMarks = new Map<string, { present: number; absent: number }>();
      Object.values(history[day] || {}).forEach((entry) => {
        const name = entry.className.trim();
        if (!name) return;
        const total = byClass.get(name) || { className: name, enrolled: 0, present: 0, absent: 0, hours: 0, subjects: [], dailyRates: [] };
        const sessionId = entry.sessionId || (entry.sessionName?.toLowerCase().includes("curriculum") ? "2" : "1");
        const subjectName = entry.sessionName || (sessionId === "2" ? "Curriculum" : "S.F.C");
        if (!total.subjects.includes(subjectName)) total.subjects.push(subjectName);
        byClass.set(name, total);
      });
      const latestByStudent = new Map<string, MisAttendanceEntry>();
      Object.values(history[day] || {}).forEach((entry) => {
        const existing = latestByStudent.get(entry.studentId);
        if (!existing || (Number(entry.updatedAt) || 0) >= (Number(existing.updatedAt) || 0)) latestByStudent.set(entry.studentId, entry);
      });
      const latestByClass = new Map<string, MisAttendanceEntry>();
      latestByStudent.forEach((entry) => {
        const name = entry.className.trim();
        if (!name) return;
        const total = byClass.get(name) || { className: name, enrolled: 0, present: 0, absent: 0, hours: 0, subjects: [], dailyRates: [] };
        const marks = dailyMarks.get(name) || { present: 0, absent: 0 };
        if (entry.status === "Present") { total.present += 1; marks.present += 1; }
        if (entry.status === "Absent") { total.absent += 1; marks.absent += 1; }
        dailyMarks.set(name, marks);
        byClass.set(name, total);
        const existing = latestByClass.get(name);
        if (!existing || (Number(entry.updatedAt) || 0) >= (Number(existing.updatedAt) || 0)) latestByClass.set(name, entry);
      });
      dailyMarksByDate.push(dailyMarks);
      latestByClass.forEach((entry, name) => {
        const sessionId = entry.sessionId || (entry.sessionName?.toLowerCase().includes("curriculum") ? "2" : "1");
        const hours = Number(entry.durationHours) || (sessionId === "2" ? 2.5 : 2);
        const total = byClass.get(name);
        if (total) total.hours += hours;
      });
    });

    byClass.forEach((total) => {
      total.dailyRates = dailyMarksByDate.map((dailyMarks) => {
        const marks = dailyMarks.get(total.className);
        const count = (marks?.present || 0) + (marks?.absent || 0);
        return { rate: count ? Math.round(((marks?.present || 0) / count) * 100) : null, present: marks?.present || 0, absent: marks?.absent || 0 };
      });
    });

    const query = search.trim().toLocaleLowerCase();
    return [...byClass.values()]
      .filter((item) => !query || item.className.toLocaleLowerCase().includes(query))
      .sort((a, b) => classOrder(a.className) - classOrder(b.className) || a.className.localeCompare(b.className, undefined, { numeric: true }));
  }, [students, dates, history, search]);

  const present = classTotals.reduce((sum, item) => sum + item.present, 0);
  const absent = classTotals.reduce((sum, item) => sum + item.absent, 0);
  const hours = classTotals.reduce((sum, item) => sum + item.hours, 0);
  const formatDateWithDay = (value: string) => new Intl.DateTimeFormat("en-PK", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date(`${value}T12:00:00`));
  const reportDate = dates[0] === dates[dates.length - 1]
    ? formatDateWithDay(dates[0])
    : `${formatDateWithDay(dates[0])} to ${formatDateWithDay(dates[dates.length - 1])}`;

  function exportReport() {
    const quote = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const rows = [
      ["AlHaq- REC MIS Daily Report"],
      ["Date", reportDate],
      [],
      ["Class", "Enrolled students", "Subject name(s)", "Present marks", "Absent marks", "Attendance rate", "Subject hours"],
      ...classTotals.map((item) => {
        const marks = item.present + item.absent;
        const rate = marks ? `${Math.round((item.present / marks) * 100)}%` : "0%";
        return [item.className, item.enrolled, item.subjects.join(", ") || "—", item.present, item.absent, rate, item.hours];
      }),
      [],
      ["Note", "If you find any attendance missing, please contact an MIS member."],
    ];
    const file = new Blob(["\uFEFF", rows.map((row) => row.map(quote).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `class-attendance-${period.toLowerCase()}-${dates[0]}-to-${dates[dates.length - 1]}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportImage() {
    const width = 1600;
    const headerHeight = 170;
    const rowHeight = 48;
    const height = headerHeight + 52 + classTotals.length * rowHeight + 72;
    const escapeXml = (value: string | number) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;").replace(/'/g, "&apos;");
    const header = `<rect width="${width}" height="${height}" fill="#ffffff"/><text x="680" y="54" text-anchor="middle" font-family="Arial,sans-serif" font-size="28" font-weight="700" fill="#0f172a">AlHaq- REC MIS Daily Report</text><text x="680" y="90" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" fill="#475569">Date: ${escapeXml(reportDate)}</text><text x="680" y="126" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#64748b">${classTotals.length} classes · Present ${present} · Absent ${absent} · Subject hours ${hours}</text>`;
    const columns = [
      { x: 130, label: "CLASS" }, { x: 310, label: "ENROLLED" }, { x: 550, label: "SUBJECT NAME(S)" },
      { x: 850, label: "PRESENT" }, { x: 980, label: "ABSENT" }, { x: 1270, label: "ATTENDANCE RATE" }, { x: 1540, label: "SUBJECT HOURS" },
    ];
    const tableTop = headerHeight;
    const tableHeader = `<rect x="32" y="${tableTop}" width="${width - 64}" height="52" rx="8" fill="#f1f5f9"/>${columns.map((column) => `<text x="${column.x}" y="${tableTop + 33}" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" font-weight="700" fill="#475569">${column.label}</text>`).join("")}`;
    const tableRows = classTotals.map((item, index) => {
      const y = tableTop + 52 + index * rowHeight;
      const marks = item.present + item.absent;
      const rate = marks ? Math.round((item.present / marks) * 100) : 0;
      const rateFill = rate >= 75 ? "#10b981" : rate >= 50 ? "#f59e0b" : "#f43f5e";
      const rateGraphic = period === "Day"
        ? `<rect x="1140" y="${y + 18}" width="190" height="10" rx="5" fill="#e2e8f0"/><rect x="1140" y="${y + 18}" width="${marks ? 190 * rate / 100 : 0}" height="10" rx="5" fill="${marks ? rateFill : "#cbd5e1"}"/><text x="1380" y="${y + 29}" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="600" fill="${marks ? rateFill : "#64748b"}">${marks ? `${rate}%` : "—"}</text>`
        : item.dailyRates.map((dailyAttendance, dayIndex) => {
          const barWidth = Math.max(2, (340 - (dates.length - 1) * 2) / dates.length);
          const barHeight = dailyAttendance.rate === null ? 3 : Math.max(3, 24 * dailyAttendance.rate / 100);
          const x = 1080 + dayIndex * (barWidth + 2);
          const fill = dailyAttendance.rate === null ? "#cbd5e1" : dailyAttendance.rate >= 75 ? "#10b981" : dailyAttendance.rate >= 50 ? "#f59e0b" : "#f43f5e";
          return `<text x="${x + barWidth / 2}" y="${y + 12}" text-anchor="middle" font-family="Arial,sans-serif" font-size="8" fill="#475569">${dailyAttendance.present}</text><rect x="${x}" y="${y + 40 - barHeight}" width="${barWidth}" height="${barHeight}" rx="2" fill="${fill}"/>`;
        }).join("") + `<text x="1460" y="${y + 29}" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="600" fill="${marks ? rateFill : "#64748b"}">${marks ? `${rate}%` : "—"}</text>`;
      const subjectNames = item.subjects.join(", ") || "—";
      return `<rect x="32" y="${y}" width="${width - 64}" height="${rowHeight}" fill="${index % 2 ? "#f8fafc" : "#ffffff"}"/><line x1="32" y1="${y + rowHeight}" x2="${width - 32}" y2="${y + rowHeight}" stroke="#e2e8f0"/><text x="130" y="${y + 30}" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" font-weight="600" fill="#0f172a">${escapeXml(item.className)}</text><text x="310" y="${y + 30}" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#334155">${item.enrolled}</text><text x="550" y="${y + 30}" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" fill="#334155">${escapeXml(subjectNames.slice(0, 48))}</text><text x="850" y="${y + 30}" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#047857">${item.present}</text><text x="980" y="${y + 30}" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#be123c">${item.absent}</text>${rateGraphic}<text x="1540" y="${y + 30}" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#1e40af">${Number.isInteger(item.hours) ? item.hours : item.hours.toFixed(1)}h</text>`;
    }).join("");
    const note = `<text x="680" y="${height - 24}" text-anchor="middle" font-family="Arial,sans-serif" font-size="14" fill="#475569">If you find any attendance missing, please contact an MIS member.</text>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${header}${tableHeader}${tableRows}${note}</svg>`;
    const svgUrl = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    const image = new window.Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const scale = 2;
      canvas.width = width * scale;
      canvas.height = height * scale;
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(svgUrl);
        return;
      }
      context.scale(scale, scale);
      context.drawImage(image, 0, 0);
      URL.revokeObjectURL(svgUrl);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `class-attendance-${period.toLowerCase()}-${dates[0]}-to-${dates[dates.length - 1]}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }, "image/png");
    };
    image.onerror = () => URL.revokeObjectURL(svgUrl);
    image.src = svgUrl;
  }

  if (permissionLoading) return <AppShell><PageHeader title="Class-wise Attendance" subtitle="Review attendance totals for each class." /><p className="text-sm text-slate-500">Checking Access permission...</p></AppShell>;
  if (!canView) return <AppShell><PageHeader title="Class-wise Attendance" subtitle="Review attendance totals for each class." /><AccessTabs activeTab="class-attendance" /><section className="card p-6 text-sm text-slate-600">Access portfolio permission is required to view class attendance.</section></AppShell>;

  return <AppShell>
    <PageHeader title="Class-wise Attendance" subtitle="Compare student attendance totals across classes." />
    <AccessTabs activeTab="class-attendance" />
    <section className="card grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_auto_1fr] lg:items-end sm:p-5">
      <label><span className="label">Choose a date</span><input className="input" type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <div className="inline-flex rounded-xl bg-slate-100 p-1" aria-label="Attendance reporting period">{(["Day", "Week", "Month"] as Period[]).map((item) => <button type="button" key={item} aria-pressed={period === item} onClick={() => setPeriod(item)} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${period === item ? "bg-white text-primary shadow-sm" : "text-slate-600 hover:text-slate-900"}`}>{item}</button>)}</div>
      <label><span className="label">Search classes</span><input className="input" type="search" placeholder="Class name" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
    </section>
    <section className="card mt-4 overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><School size={19} /></span><div><h2 className="font-bold text-slate-900">Class attendance summary</h2><p className="text-xs text-slate-500">Totals for the selected {period.toLowerCase()}.</p></div></div><div className="flex flex-wrap gap-2"><button type="button" onClick={exportReport} disabled={!classTotals.length} className="btn-secondary !px-3 !py-2 text-xs"><Download size={14} />Export CSV</button><button type="button" onClick={exportImage} disabled={!classTotals.length} className="btn-secondary !px-3 !py-2 text-xs"><ImageIcon size={14} />Export PNG</button></div></header>
      <div className="grid grid-cols-3 gap-2 border-b border-slate-100 p-4 sm:gap-3"><div className="rounded-xl bg-emerald-50 p-3 text-center"><p className="text-lg font-bold text-emerald-700">{present}</p><p className="text-xs text-emerald-700">Present marks</p></div><div className="rounded-xl bg-rose-50 p-3 text-center"><p className="text-lg font-bold text-rose-700">{absent}</p><p className="text-xs text-rose-700">Absent marks</p></div><div className="rounded-xl bg-blue-50 p-3 text-center"><p className="text-lg font-bold text-blue-700">{Number.isInteger(hours) ? hours : hours.toFixed(1)}h</p><p className="text-xs text-blue-700">Subject hours</p></div></div>
      {error && <p role="alert" className="m-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {loading ? <p className="p-6 text-sm text-slate-500">Loading class attendance...</p> : classTotals.length ? <>
        <div className="divide-y divide-slate-100 sm:hidden">{classTotals.map((item) => { const marks = item.present + item.absent; const rate = marks ? Math.round((item.present / marks) * 100) : 0; return <article key={item.className} className="p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold text-slate-900">{item.className}</h3><p className="mt-1 text-xs text-slate-500">{item.subjects.join(", ") || "No subject recorded"}</p></div><span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{item.enrolled} enrolled</span></div><div className="mt-3 grid grid-cols-3 gap-2 text-center"><div className="rounded-lg bg-emerald-50 p-2"><p className="font-bold text-emerald-700">{item.present}</p><p className="text-[10px] text-emerald-700">Present</p></div><div className="rounded-lg bg-rose-50 p-2"><p className="font-bold text-rose-700">{item.absent}</p><p className="text-[10px] text-rose-700">Absent</p></div><div className="rounded-lg bg-blue-50 p-2"><p className="font-bold text-blue-700">{Number.isInteger(item.hours) ? item.hours : item.hours.toFixed(1)}h</p><p className="text-[10px] text-blue-700">Subject hours</p></div></div><div className="mt-3"><p className="mb-2 text-xs font-semibold text-slate-600">Attendance rate</p><AttendanceRateCell period={period} dates={dates} dailyRates={item.dailyRates} rate={rate} markedCount={marks} /></div></article>; })}</div>
        <div className="hidden overflow-x-auto sm:block"><table className="w-full min-w-[1100px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Class</th><th className="px-4 py-3 text-right">Enrolled</th><th className="px-4 py-3">Subject name(s)</th><th className="px-4 py-3 text-right">Present</th><th className="px-4 py-3 text-right">Absent</th><th className="px-4 py-3">Attendance rate</th><th className="px-4 py-3 text-right">Subject hours</th></tr></thead><tbody className="divide-y divide-slate-100">{classTotals.map((item) => { const marks = item.present + item.absent; const rate = marks ? Math.round((item.present / marks) * 100) : 0; return <tr key={item.className} className="hover:bg-slate-50/70"><th className="px-4 py-3 font-semibold text-slate-900">{item.className}</th><td className="px-4 py-3 text-right text-slate-600">{item.enrolled}</td><td className="px-4 py-3 text-slate-600">{item.subjects.join(", ") || "—"}</td><td className="px-4 py-3 text-right font-semibold text-emerald-700">{item.present}</td><td className="px-4 py-3 text-right font-semibold text-rose-700">{item.absent}</td><td className="px-4 py-3"><AttendanceRateCell period={period} dates={dates} dailyRates={item.dailyRates} rate={rate} markedCount={marks} /></td><td className="px-4 py-3 text-right font-semibold text-blue-800">{Number.isInteger(item.hours) ? item.hours : item.hours.toFixed(1)}h</td></tr>; })}</tbody></table></div>
      </> : <div className="p-6"><Empty text={search.trim() ? "No classes match your search." : "No classes found in Registration Data."} /></div>}
    </section>
  </AppShell>;
}
