"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { jsPDF } from "jspdf";
import { CalendarDays, Check, ChevronDown, Download, Pencil, Plus, Search, Trash2, Users, X } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { StudentAdmission, WaezSession, WaezSessionStudent } from "@/lib/data";
import { deleteWaezSession, saveWaezSession, subscribeLibraryStudents, subscribeWaezSessions } from "@/lib/realtime-data";
import { hasPortfolioWriteAccess, useCurrentPerson } from "@/lib/use-current-person";

type CurriculumTopic = { module: string; theme: string; topic: string };
type SessionForm = { topicKey: string; topic: string; module: string; theme: string; speakerName: string; feedback: string; date: string };
const blankForm = (): SessionForm => ({ topicKey: "", topic: "", module: "", theme: "", speakerName: "", feedback: "", date: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" }) });
const curriculumTopicKey = (item: CurriculumTopic) => `${item.module}::${item.theme}::${item.topic}`;
const fullName = (student: StudentAdmission) => [student.firstName, student.middleName, student.lastName].filter(Boolean).join(" ");
const isClassSevenOrAbove = (className: string) => {
  const match = className.trim().match(/^(?:class|grade)?\s*(\d+)\b/i);
  return Boolean(match && Number(match[1]) >= 7);
};
const studentChoice = (student: StudentAdmission): WaezSessionStudent => ({
  id: student.id,
  name: fullName(student),
  className: student.recClass || student.schoolClass || "",
});
const dateLabel = (value: string) => {
  if (!value) return "Date not set";
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-PK", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Karachi" }).format(new Date(Date.UTC(year, month - 1, day, 12)));
};

function downloadSessionReport(session: WaezSession) {
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 48;
  const contentWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (height: number) => {
    if (y + height > pageHeight - margin) {
      pdf.addPage();
      y = margin;
    }
  };
  const writeLines = (text: string, options?: { indent?: number; size?: number; color?: [number, number, number]; bold?: boolean }) => {
    const size = options?.size ?? 10;
    const lineHeight = size * 1.45;
    const lines = pdf.splitTextToSize(text || "-", contentWidth - (options?.indent ?? 0)) as string[];
    pdf.setFont("helvetica", options?.bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(...(options?.color ?? [51, 65, 85]));
    for (const line of lines) {
      ensureSpace(lineHeight + 4);
      pdf.text(line, margin + (options?.indent ?? 0), y);
      y += lineHeight;
    }
  };
  const section = (title: string) => {
    ensureSpace(34);
    y += 8;
    pdf.setFillColor(239, 246, 255);
    pdf.roundedRect(margin, y - 12, contentWidth, 24, 5, 5, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.setTextColor(30, 64, 175);
    pdf.text(title.toUpperCase(), margin + 10, y + 4);
    y += 24;
  };
  const field = (label: string, value: string) => {
    ensureSpace(40);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(label.toUpperCase(), margin, y);
    y += 14;
    writeLines(value || "Not recorded", { size: 10 });
    y += 6;
  };
  const roster = (title: string, rosterStudents: WaezSessionStudent[] | undefined) => {
    section(`${title}${rosterStudents ? ` (${rosterStudents.length})` : ""}`);
    if (!rosterStudents) {
      writeLines("Not recorded", { indent: 8, size: 10, color: [100, 116, 139] });
    } else if (!rosterStudents.length) {
      writeLines("None", { indent: 8, size: 10, color: [100, 116, 139] });
    } else {
      rosterStudents.forEach((student, index) => {
        writeLines(`${index + 1}. ${student.name}${student.className ? ` - ${student.className}` : ""}`, { indent: 8, size: 10 });
      });
    }
    y += 4;
  };

  const titleLines = pdf.splitTextToSize(session.topic || "Waez Session", contentWidth - 32) as string[];
  const headerHeight = Math.max(78, 42 + titleLines.length * 22);
  ensureSpace(headerHeight + 16);
  pdf.setFillColor(15, 23, 42);
  pdf.roundedRect(margin, y, contentWidth, headerHeight, 8, 8, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(18);
  pdf.setTextColor(255, 255, 255);
  pdf.text(titleLines, margin + 16, y + 26);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10);
  pdf.setTextColor(203, 213, 225);
  pdf.text(`Waez Session Report  |  ${dateLabel(session.date)}`, margin + 16, y + headerHeight - 14);
  y += headerHeight + 16;

  section("Session Details");
  field("Module", session.module || "Not recorded");
  field("Theme", session.theme || "Not recorded");
  field("Speaker", session.speakerName || "Not recorded");
  field("Feedback", session.feedback || "No feedback recorded");

  const attendanceRecorded = session.attendanceRecorded || session.absentees !== undefined;
  roster("Present Students", attendanceRecorded ? session.attendees || session.students || [] : undefined);
  roster("Absent Students", attendanceRecorded ? session.absentees || [] : undefined);

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(148, 163, 184);
    pdf.text(`Waez Session Report  |  Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 24, { align: "right" });
  }

  const slug = (session.topic || "waez-session").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "waez-session";
  pdf.save(`waez-session-${slug}-${session.date || "report"}.pdf`);
}

export function WaezSessions({ curriculumItems }: { curriculumItems: CurriculumTopic[] }) {
  const { person, loading: permissionLoading } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "waez");
  const [sessions, setSessions] = useState<WaezSession[]>([]);
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [studentsLoaded, setStudentsLoaded] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<WaezSession | null>(null);
  const [attendanceSession, setAttendanceSession] = useState<WaezSession | null>(null);
  const [form, setForm] = useState<SessionForm>(blankForm);
  const [selectedStudents, setSelectedStudents] = useState<WaezSessionStudent[]>([]);
  const [query, setQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownRect, setDropdownRect] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const attendanceSearchRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [attendanceError, setAttendanceError] = useState("");

  useEffect(() => {
    const stopSessions = subscribeWaezSessions((items) => { setSessions(items); setLoading(false); }, (reason) => { setError(reason); setLoading(false); });
    const stopStudents = subscribeLibraryStudents(
      (items) => { setStudents(items); setStudentsLoaded(true); },
      (reason) => { setError(reason); setStudentsLoaded(false); },
    );
    return () => { stopSessions(); stopStudents(); };
  }, []);

  useEffect(() => {
    if (!dropdownOpen || !attendanceSession) return;
    const reposition = () => {
      const anchor = attendanceSearchRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const below = Math.max(0, window.innerHeight - rect.bottom - 16);
      const above = Math.max(0, rect.top - 16);
      const placeAbove = below < 220 && above > below;
      const maxHeight = Math.max(100, Math.min(240, (placeAbove ? above : below) - 8));
      setDropdownRect({
        top: placeAbove ? rect.top - maxHeight - 8 : rect.bottom + 8,
        left: rect.left,
        width: rect.width,
        maxHeight,
      });
    };
    reposition();
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [dropdownOpen, attendanceSession]);

  const availableStudents = useMemo(() => students
    .filter((student) => student.status !== "Not Active" && student.status !== "TC" && isClassSevenOrAbove(student.recClass))
    .map(studentChoice)
    .filter((student) => student.name)
    .sort((a, b) => a.name.localeCompare(b.name)), [students]);
  const filteredStudents = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return availableStudents;
    return availableStudents.filter((student) => `${student.name} ${student.className}`.toLowerCase().includes(value));
  }, [availableStudents, query]);

  function openCreate() {
    setEditing(null);
    setForm(blankForm());
    setFormError("");
    setError("");
    setFormOpen(true);
  }

  function openEdit(session: WaezSession) {
    setEditing(session);
    const curriculumItem = curriculumItems.find((item) => item.topic === session.topic && (!session.module || item.module === session.module) && (!session.theme || item.theme === session.theme));
    setForm({
      topicKey: curriculumItem ? curriculumTopicKey(curriculumItem) : `existing:${session.topic}`,
      topic: session.topic,
      module: session.module || curriculumItem?.module || "",
      theme: session.theme || curriculumItem?.theme || "",
      speakerName: session.speakerName,
      feedback: session.feedback || "",
      date: session.date,
    });
    setFormError("");
    setError("");
    setFormOpen(true);
  }

  function toggleStudent(student: WaezSessionStudent) {
    setSelectedStudents((current) => current.some((item) => item.id === student.id)
      ? current.filter((item) => item.id !== student.id)
      : [...current, student]);
  }

  function openAttendance(session: WaezSession) {
    setAttendanceSession(session);
    setSelectedStudents(session.attendees || session.students || []);
    setQuery("");
    setDropdownOpen(false);
    setAttendanceError("");
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || busy) return;
    try {
      setBusy(true);
      setFormError("");
      setError("");
      await saveWaezSession({
        topic: form.topic.trim(),
        module: form.module,
        theme: form.theme,
        speakerName: form.speakerName.trim(),
        feedback: form.feedback.trim(),
        date: form.date,
        attendees: editing?.attendees || editing?.students || [],
        ...(editing?.absentees !== undefined ? { absentees: editing.absentees } : {}),
        ...(editing?.attendanceRecorded ? { attendanceRecorded: true } : {}),
      }, editing?.id);
      setFormOpen(false);
      setEditing(null);
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : "Unable to save the Waez session.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAttendance() {
    if (!attendanceSession || !canWrite || busy || !studentsLoaded) return;
    try {
      setBusy(true);
      setAttendanceError("");
      const attendedIds = new Set(selectedStudents.map((student) => student.id));
      const absentees = availableStudents.filter((student) => !attendedIds.has(student.id));
      await saveWaezSession({
        topic: attendanceSession.topic,
        module: attendanceSession.module || "",
        theme: attendanceSession.theme || "",
        speakerName: attendanceSession.speakerName,
        date: attendanceSession.date,
        attendees: selectedStudents,
        absentees,
        attendanceRecorded: true,
      }, attendanceSession.id);
      setAttendanceSession(null);
    } catch (reason) {
      setAttendanceError(reason instanceof Error ? reason.message : "Unable to save session attendance.");
    } finally {
      setBusy(false);
    }
  }

  async function removeSession(session: WaezSession) {
    if (!canWrite || busy || !window.confirm(`Delete the Waez session “${session.topic}”?`)) return;
    try {
      setBusy(true);
      setError("");
      await deleteWaezSession(session.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to delete the Waez session.");
    } finally {
      setBusy(false);
    }
  }

  return <AppShell>
    <PageHeader title="Waez Session" subtitle="Create and manage Waez sessions." action={<div className="flex flex-wrap gap-2">
      <Link href="/portfolio/waez" className="btn-secondary">Waez Curriculum</Link>
      {canWrite && <button type="button" onClick={openCreate} className="btn-primary"><Plus size={16} /> Create Session</button>}
    </div>} />

    {!formOpen && !attendanceSession && error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
    {!permissionLoading && !canWrite && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Read-only access: Waez write access is required to create or edit sessions.</p>}

    <section className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
        <div><h2 className="font-bold text-slate-900">Saved Sessions</h2><p className="mt-1 text-xs text-slate-500">{sessions.length} session{sessions.length === 1 ? "" : "s"}</p></div>
        <CalendarDays className="text-blue-600" size={19} />
      </div>
      {loading ? <p className="p-6 text-center text-sm text-slate-500">Loading Waez sessions...</p> : sessions.length ? <div className="divide-y divide-slate-100">
        {sessions.map((session) => {
          const curriculumItem = curriculumItems.find((item) => item.topic === session.topic && (!session.module || item.module === session.module) && (!session.theme || item.theme === session.theme));
          const details = [
            { label: "Module", value: session.module || curriculumItem?.module || "—" },
            { label: "Theme", value: session.theme || curriculumItem?.theme || "—" },
          ];
          const attendees = session.attendees || session.students || [];
          const absentees = session.absentees || [];
          const attendanceRecorded = session.attendanceRecorded || session.absentees !== undefined;
          return <article key={session.id} className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-slate-900">{session.topic}</h3><Badge tone="blue">{dateLabel(session.date)}</Badge></div>
              <p className="mt-1 text-sm font-bold text-blue-700">Speaker: {session.speakerName}</p>
              <p className="mt-2 break-words text-sm text-slate-600">
                <span>Module: {details[0].value}</span>
                <span className="mx-2 text-slate-300">·</span>
                <span>Theme: {details[1].value}</span>
              </p>
              <div className="mt-2 flex items-start gap-2 text-xs text-slate-500"><Users size={14} className="mt-0.5 shrink-0" /><p>{attendees.length} present <span className="mx-1 text-slate-300">·</span> {attendanceRecorded ? `${absentees.length} absent` : "Absences not recorded"}</p></div>
            </div>
            <div className="flex flex-wrap items-center gap-1"><button type="button" onClick={() => downloadSessionReport(session)} className="btn-secondary !px-3 !py-2 text-xs"><Download size={14} /> Report PDF</button>{canWrite && <><button type="button" onClick={() => openAttendance(session)} className="btn-secondary !px-3 !py-2 text-xs"><Users size={14} />{attendanceRecorded || attendees.length ? "Edit Attendance" : "Add Attendance"}</button><button type="button" onClick={() => openEdit(session)} className="btn-icon" aria-label={`Edit ${session.topic}`} title="Edit session"><Pencil size={16} /></button><button type="button" onClick={() => void removeSession(session)} disabled={busy} className="btn-icon text-rose-600 hover:bg-rose-50" aria-label={`Delete ${session.topic}`} title="Delete session"><Trash2 size={16} /></button></>}</div>
          </article>;
        })}
      </div> : <Empty text="No Waez sessions have been created yet." />}
    </section>

    {formOpen && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-3 sm:p-5" role="dialog" aria-modal="true" aria-labelledby="waez-session-title" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setFormOpen(false); }}>
      <section className="card flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden shadow-2xl">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 p-4 sm:p-5">
          <div><h2 id="waez-session-title" className="text-lg font-bold text-slate-900">{editing ? "Edit Waez Session" : "Create Waez Session"}</h2><p className="mt-1 text-sm text-slate-500">Enter the session topic, speaker, and date.</p></div>
          <button type="button" onClick={() => setFormOpen(false)} disabled={busy} className="btn-icon" aria-label="Close session form"><X size={18} /></button>
        </div>
        {(formError || (!attendanceSession && error)) && <p role="alert" className="mx-4 mt-3 shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 sm:mx-5">{formError || error}</p>}
        <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
            <label className="flex flex-col gap-1.5"><span className="text-sm font-semibold text-slate-700">Topic</span><select className="input h-11 w-full" value={form.topicKey} onChange={(event) => {
              const value = event.target.value;
              const selected = curriculumItems.find((item) => curriculumTopicKey(item) === value);
              setForm((current) => selected
                ? { ...current, topicKey: value, topic: selected.topic, module: selected.module, theme: selected.theme }
                : { ...current, topicKey: value, topic: value.startsWith("existing:") ? current.topic : "", module: "", theme: "" });
            }} required autoFocus>
              <option value="" disabled>Select a topic from Waez Curriculum</option>
              {form.topic && !curriculumItems.some((item) => item.topic === form.topic) && <option value={form.topicKey}>{form.topic} (existing topic)</option>}
              {curriculumItems.map((item) => <option key={curriculumTopicKey(item)} value={curriculumTopicKey(item)}>{item.topic} · {item.theme} · {item.module}</option>)}
            </select></label>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><span className="label">Module</span><div aria-live="polite" className="flex min-h-11 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700">{form.module || "Select a topic to show its module"}</div></div>
              <div><span className="label">Theme</span><div aria-live="polite" className="flex min-h-11 items-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700">{form.theme || "Select a topic to show its theme"}</div></div>
            </div>
            <label className="flex flex-col gap-1.5"><span className="text-sm font-semibold text-slate-700">Speaker Name</span><input className="input h-11 w-full" value={form.speakerName} onChange={(event) => setForm((current) => ({ ...current, speakerName: event.target.value }))} required placeholder="Enter speaker name" /></label>
            <label className="flex flex-col gap-1.5"><span className="text-sm font-semibold text-slate-700">Date</span><input type="date" className="input h-11 w-full" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} required /></label>
            <label className="flex flex-col gap-1.5"><span className="text-sm font-semibold text-slate-700">Session Feedback</span><textarea className="input min-h-28 w-full resize-y py-3" value={form.feedback} onChange={(event) => setForm((current) => ({ ...current, feedback: event.target.value }))} placeholder="Add observations, reflections, or follow-up notes for this session." /></label>
          </div>
          <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 p-4 sm:p-5">
            <button type="button" className="btn-secondary" onClick={() => setFormOpen(false)} disabled={busy}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={busy || permissionLoading || !canWrite}>{busy ? "Saving..." : editing ? "Update Session" : "Save Session"}</button>
          </div>
        </form>
      </section>
    </div>}

    {attendanceSession && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/50 p-2 sm:p-3" role="dialog" aria-modal="true" aria-labelledby="waez-attendance-title" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setAttendanceSession(null); }}>
      <section className="card flex h-[96dvh] max-h-[calc(100dvh-1rem)] w-full max-w-2xl flex-col overflow-hidden shadow-2xl sm:max-h-[calc(100dvh-1.5rem)]">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 p-4 sm:p-5">
          <div><h2 id="waez-attendance-title" className="text-lg font-bold text-slate-900">Session Attendance</h2><p className="mt-1 text-sm text-slate-500">{attendanceSession.topic} · {dateLabel(attendanceSession.date)}</p></div>
          <button type="button" onClick={() => setAttendanceSession(null)} disabled={busy} className="btn-icon" aria-label="Close attendance"><X size={18} /></button>
        </div>
        {(attendanceError || error) && <p role="alert" className="mx-4 mt-3 shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 sm:mx-5">{attendanceError || error}</p>}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-semibold text-slate-700">Students who attended</h3><p className="mt-1 text-xs text-slate-500">Search and select each student who attended. Unselected Class 7+ students are saved as absent.</p></div><span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{selectedStudents.length} attended · {Math.max(0, availableStudents.length - availableStudents.filter((student) => selectedStudents.some((selected) => selected.id === student.id)).length)} absent</span></div>
          {selectedStudents.length > 0 && <div className="flex flex-wrap gap-1.5">{selectedStudents.map((student) => <button type="button" key={student.id} onClick={() => toggleStudent(student)} className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700" aria-label={`Remove ${student.name}`}><span className="truncate">{student.name}{student.className ? ` · ${student.className}` : ""}</span><X size={12} /></button>)}</div>}
          <div className="relative" ref={attendanceSearchRef}>
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input className="input h-11 w-full pl-9 pr-9" value={query} onChange={(event) => { setQuery(event.target.value); setDropdownOpen(true); }} onFocus={() => setDropdownOpen(true)} onBlur={() => window.setTimeout(() => setDropdownOpen(false), 150)} autoComplete="off" placeholder="Search students by name or class..." aria-expanded={dropdownOpen} />
            <ChevronDown className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition ${dropdownOpen ? "rotate-180" : ""}`} size={16} />
          </div>
          <div className="flex items-center justify-between gap-3"><span className="text-xs text-slate-500">{availableStudents.length} Class 7+ students available</span><div className="flex gap-3"><button type="button" onClick={() => setSelectedStudents((current) => query.trim() ? Array.from(new Map([...current, ...filteredStudents].map((student) => [student.id, student])).values()) : filteredStudents)} className="text-xs font-semibold text-blue-700 hover:underline">{query.trim() ? "Select matching" : "Select all"}</button><button type="button" onClick={() => setSelectedStudents([])} className="text-xs font-semibold text-slate-500 hover:underline">Clear</button></div></div>
        </div>
        <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 p-4 sm:p-5">
          <button type="button" className="btn-secondary" onClick={() => setAttendanceSession(null)} disabled={busy}>Cancel</button>
          <button type="button" className="btn-primary" onClick={() => void saveAttendance()} disabled={busy || permissionLoading || !canWrite || !studentsLoaded}>{busy ? "Saving..." : "Save Attendance"}</button>
        </div>
      </section>
    </div>}
    {attendanceSession && dropdownOpen && dropdownRect && typeof document !== "undefined" && createPortal(
      <div style={{ top: dropdownRect.top, left: dropdownRect.left, width: dropdownRect.width, maxHeight: dropdownRect.maxHeight }} className="fixed z-[100] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
        {filteredStudents.length ? filteredStudents.map((student) => {
          const selected = selectedStudents.some((item) => item.id === student.id);
          return <button type="button" key={student.id} onMouseDown={(event) => event.preventDefault()} onClick={() => toggleStudent(student)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-blue-50">
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${selected ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 text-transparent"}`}><Check size={13} /></span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{student.name}</span><span className="block truncate text-xs text-slate-500">{student.className || "Class not set"}</span></span>
          </button>;
        }) : <p className="px-3 py-3 text-sm text-slate-500">{students.length ? "No matching students found." : "No students are available."}</p>}
      </div>,
      document.body,
    )}
  </AppShell>;
}
