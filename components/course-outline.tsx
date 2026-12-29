"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, CheckCircle2, Clock3, Printer, Search } from "lucide-react";
import { CurriculumProgress } from "@/lib/data";
import { subscribeCurriculumProgress } from "@/lib/realtime-data";

type CourseOutlineRow = { row: number; group: string; topic: string };
type CourseOutlineClass = { id: string; sheetName: string; title: string; rows: CourseOutlineRow[] };
type OutlineTopic = { row: number; topic: string; status: "" | "IP" | "C" };

export function CourseOutline({ classes, academicYear }: { classes: CourseOutlineClass[]; academicYear: string }) {
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || "");
  const [query, setQuery] = useState("");
  const [updates, setUpdates] = useState<Record<string, CurriculumProgress>>({});
  const [error, setError] = useState("");
  const selectedClass = classes.find((item) => item.id === selectedClassId) || classes[0];
  const normalizedQuery = query.trim().toLowerCase();
  useEffect(() => subscribeCurriculumProgress((items) => setUpdates(Object.fromEntries(items.map((item) => [`${item.classId}:${item.row}`, item]))), setError), []);
  const themes = useMemo(() => {
    if (!selectedClass) return [];
    const visibleRows = selectedClass.rows.filter((row) => row.topic?.trim() && !updates[`${selectedClass.id}:${row.row}`]?.deleted);
    const importedRows = visibleRows.map((row) => {
      const saved = updates[`${selectedClass.id}:${row.row}`];
      return { row: row.row, theme: saved?.theme ?? row.group, topic: saved?.topic ?? row.topic, status: saved?.progress ?? "" };
    });
    const importedIds = new Set(visibleRows.map((row) => row.row));
    const addedRows = Object.values(updates).filter((saved) => saved.classId === selectedClass.id && saved.topic && !saved.deleted && !importedIds.has(saved.row)).map((saved) => ({ row: saved.row, theme: saved.theme, topic: saved.topic, status: saved.progress }));
    const grouped = new Map<string, OutlineTopic[]>();
    [...importedRows, ...addedRows].forEach((row) => {
      const topic = row.topic?.trim();
      if (!topic) return;
      const theme = row.theme?.trim() || "General Topics";
      if (normalizedQuery && !theme.toLowerCase().includes(normalizedQuery) && !topic.toLowerCase().includes(normalizedQuery)) return;
      grouped.set(theme, [...(grouped.get(theme) || []), { row: row.row, topic, status: row.status }]);
    });
    return Array.from(grouped, ([name, topics]) => ({ name, topics }));
  }, [selectedClass, normalizedQuery, updates]);
  const topicCount = themes.reduce((total, theme) => total + theme.topics.length, 0);
  const printOutline = () => {
    document.body.classList.add("printing-course-outline");
    window.addEventListener("afterprint", () => document.body.classList.remove("printing-course-outline"), { once: true });
    window.print();
  };

  return <div className="course-outline-page space-y-4">
    <section className="course-outline-controls card grid gap-4 p-4 sm:grid-cols-[minmax(200px,280px)_1fr_auto] sm:items-end">
      <label className="field flex flex-col gap-1.5"><span className="text-sm font-semibold text-slate-700">Class</span><select className="input h-11 w-full" value={selectedClass?.id || ""} onChange={(event) => setSelectedClassId(event.target.value)}><option value="" disabled>Select a class</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.sheetName}</option>)}</select></label>
      <label className="field relative flex flex-col gap-1.5"><span className="text-sm font-semibold text-slate-700">Search outline</span><Search className="pointer-events-none absolute bottom-3 left-3 text-slate-400" size={17} /><input className="input h-11 w-full pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search themes and topics" /></label>
      <div className="rounded-lg bg-blue-50 px-4 py-2.5 text-sm text-blue-800"><span className="font-bold">{topicCount}</span> topics shown</div>
    </section>
    {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">Unable to load topic progress: {error}</p>}

    {!selectedClass ? <section className="card p-8 text-center text-sm text-slate-500">No course outlines are available.</section> : themes.length ? <>
      <div className="course-outline-print-heading flex flex-wrap items-center justify-between gap-3 px-1"><div className="flex items-center gap-2"><BookOpen size={18} className="text-blue-700" /><h2 className="font-bold text-slate-900">{selectedClass.title} Course Outline</h2><span className="text-sm text-slate-500">· {academicYear}</span></div><div className="flex flex-wrap items-center gap-3"><div className="flex items-center gap-3 text-xs text-slate-600"><span className="inline-flex items-center gap-1"><CheckCircle2 size={15} className="text-emerald-600" /> Complete</span><span className="inline-flex items-center gap-1"><Clock3 size={15} className="text-amber-600" /> In progress</span></div><button type="button" className="btn-primary" onClick={printOutline}><Printer size={16} /> Print / Download A4</button></div></div>
      <div className="course-outline-themes grid gap-4 lg:grid-cols-2">{themes.map((theme) => <section key={theme.name} className="card overflow-hidden"><div className="border-b border-slate-100 bg-slate-50 px-4 py-3"><h3 className="whitespace-pre-line font-bold text-slate-900">{theme.name}</h3><p className="mt-1 text-xs text-slate-500">{theme.topics.length} topic{theme.topics.length === 1 ? "" : "s"}</p></div><ol className="list-decimal space-y-2 px-9 py-4 text-sm text-slate-700">{theme.topics.map((item) => <li key={item.row} className="pl-1"><span className="inline-flex items-start gap-2">{item.topic}{item.status === "C" ? <span role="img" aria-label="Complete" title="Complete"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-emerald-600" /></span> : item.status === "IP" ? <span role="img" aria-label="In progress" title="In progress"><Clock3 size={17} className="mt-0.5 shrink-0 text-amber-600" /></span> : null}</span></li>)}</ol></section>)}</div>
    </> : <section className="card p-8 text-center"><BookOpen className="mx-auto h-8 w-8 text-blue-500" /><p className="mt-3 font-semibold text-slate-800">No matching topics</p><p className="mt-1 text-sm text-slate-500">Try another search term or choose a different class.</p></section>}
  </div>;
}
