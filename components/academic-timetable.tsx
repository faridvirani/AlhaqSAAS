"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Check, Save } from "lucide-react";
import { AcademicClassTimetable, AcademicTimetableSlot, defaultMisAttendanceSessions, MisAttendanceSessionSetting } from "@/lib/data";
import { saveAcademicTimetables, subscribeAcademicTimetables, subscribeMisAttendanceSubjects } from "@/lib/realtime-data";
import { hasAcademicAccess, hasAcademicWriteAccess, useCurrentPerson } from "@/lib/use-current-person";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Saturday", "Sunday"];
const dayKey = (day: string) => day.toLowerCase();
const classRank = (name: string) => {
  const normalized = name.trim().toUpperCase().replace(/[.\s-]+/g, "");
  if (normalized === "IBT" || normalized === "IBTEDA" || normalized === "IBTIDA") return 0;
  if (normalized === "NURSERY") return 1;
  if (normalized === "KGI") return 2;
  if (normalized === "KGII") return 3;
  const grade = normalized.match(/^CLASS(\d+)$/);
  if (grade) return 3 + Number(grade[1]);
  if (normalized === "HREI" || normalized === "ICHARI1") return 20;
  if (normalized === "HREII" || normalized === "ICHARI2") return 21;
  return 100;
};

export function AcademicTimetable({ classes }: { classes: { id: string; name: string }[] }) {
  const { person, loading: accessLoading } = useCurrentPerson();
  const canView = hasAcademicAccess(person);
  const canEdit = hasAcademicWriteAccess(person);
  const orderedClasses = useMemo(() => [...classes].sort((left, right) => classRank(left.name) - classRank(right.name)), [classes]);
  const [timetables, setTimetables] = useState<Record<string, AcademicClassTimetable>>({});
  const [subjects, setSubjects] = useState<MisAttendanceSessionSetting[]>(defaultMisAttendanceSessions);
  const [drafts, setDrafts] = useState<Record<string, Record<string, AcademicTimetableSlot>>>({});
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!canView) return;
    const stopTimetables = subscribeAcademicTimetables((items) => {
      setTimetables(items);
      const allowedDays = new Set(DAYS.map(dayKey));
      setDrafts(Object.fromEntries(orderedClasses.map((item) => [item.id, Object.fromEntries(
        Object.entries(items[item.id]?.slots || {}).filter(([day]) => allowedDays.has(day)),
      )])));
      setLoaded(true);
    }, (message) => { setError(message); setLoaded(true); });
    const stopSubjects = subscribeMisAttendanceSubjects(setSubjects, setError);
    return () => { stopTimetables(); stopSubjects(); };
  }, [canView, orderedClasses]);

  const subjectById = useMemo(() => new Map(subjects.map((subject) => [subject.id, subject])), [subjects]);
  const setSlot = (classId: string, day: string, subjectId: string) => {
    const key = dayKey(day);
    setDrafts((current) => {
      const next = { ...current, [classId]: { ...(current[classId] || {}) } };
      const subject = subjectById.get(subjectId);
      if (subject) next[classId][key] = { subjectId: subject.id, subjectName: subject.name };
      else delete next[classId][key];
      return next;
    });
    setSaved(false);
  };

  const save = async () => {
    if (!canEdit) return;
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      await saveAcademicTimetables({
        days: DAYS,
        classes: orderedClasses.map((item) => ({ classId: item.id, className: item.name, slots: drafts[item.id] || {} })),
      });
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save this timetable.");
    } finally {
      setSaving(false);
    }
  };

  if (accessLoading) return <p className="text-sm text-slate-500">Checking Academic access...</p>;
  if (!canView) return <section className="card p-6 text-sm text-slate-600">Academic access is required to view the timetable.</section>;
  if (!orderedClasses.length) return <section className="card p-6 text-sm text-slate-600">No classes are configured.</section>;

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="font-bold text-slate-900">Weekly class timetable</h2><p className="mt-1 text-sm text-slate-500">Choose a subject for each class and day.</p></div>
        <div className="flex items-center gap-3">
          {saved && <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700"><Check size={16} />Saved</span>}
          {canEdit && <button type="button" className="btn-primary inline-flex items-center gap-2" onClick={save} disabled={saving || !loaded}><Save size={16} />{saving ? "Saving..." : "Save timetable"}</button>}
        </div>
      </div>
      {error && <p className="mx-5 mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="p-5">
        <div className="mb-4 flex items-center gap-2 text-sm text-slate-500"><CalendarClock size={17} />Subjects come from MIS attendance subject settings.</div>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead><tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500"><th className="sticky left-0 z-10 border-b border-r border-slate-200 bg-slate-50 px-4 py-3">Class</th>{DAYS.map((day) => <th key={day} className="border-b border-slate-200 px-3 py-3">{day}</th>)}</tr></thead>
            <tbody>{orderedClasses.map((classItem) => <tr key={classItem.id} className="border-b border-slate-100 last:border-0"><th className="sticky left-0 border-r border-slate-200 bg-white px-4 py-2 text-left font-semibold text-slate-700">{classItem.name}</th>{DAYS.map((day) => {
              const value = drafts[classItem.id]?.[dayKey(day)];
              const selectedSubject = value && subjectById.has(value.subjectId) ? value.subjectId : value ? "__removed" : "";
              return <td key={day} className="min-w-32 px-2 py-2"><select aria-label={`${classItem.name}, ${day}`} className="input min-w-32 py-2 text-xs" value={selectedSubject} disabled={!canEdit} onChange={(event) => setSlot(classItem.id, day, event.target.value)}><option value="">Select subject</option>{value && selectedSubject === "__removed" && <option value="__removed" disabled>{value.subjectName} (removed from MIS)</option>}{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></td>;
            })}</tr>)}</tbody>
          </table>
        </div>
        {!canEdit && <p className="mt-3 text-xs text-slate-500">You have read-only access to this timetable.</p>}
      </div>
    </section>
  );
}
