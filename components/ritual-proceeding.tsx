"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Settings2, Save, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import { HrRecord, RitualDataSettings, RitualProceeding, RitualProceedingPerson, RitualProceedingRow, StudentAdmission } from "@/lib/data";
import {
  saveRitualProceeding,
  subscribeStaffDirectory,
  subscribeLibraryStudents,
  subscribeRitualDataSettings,
  subscribeRitualProceedings,
} from "@/lib/realtime-data";
import { hasPortfolioWriteAccess, useCurrentPerson } from "@/lib/use-current-person";

type RitualPerson = { id: string; type: "Student" | "HR"; name: string; detail: string };

const EMPTY_ROW: RitualProceedingRow = {
  people: [],
  turn: "",
  remarks: "",
};
const INITIAL_ROWS = 5;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function blankRows(count = INITIAL_ROWS): RitualProceedingRow[] {
  return Array.from({ length: count }, () => ({ ...EMPTY_ROW }));
}

function displayDate(value: string) {
  if (!value) return "";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-PK", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function rowsFor(proceeding?: RitualProceeding) {
  const savedRows = (proceeding?.rows || []).map((row) => {
    const legacyRow = row as RitualProceedingRow & { personName?: string; personId?: string; personType?: "Student" | "HR" };
    const legacyPerson = legacyRow.personName ? [{
      name: legacyRow.personName,
      ...(legacyRow.personId ? { id: legacyRow.personId } : {}),
      ...(legacyRow.personType ? { type: legacyRow.personType } : {}),
    }] : [];
    return {
      ...EMPTY_ROW,
      people: Array.isArray(legacyRow.people) ? legacyRow.people : legacyPerson,
      turn: row.turn || "",
      remarks: row.remarks || "",
    };
  });
  return [...savedRows, ...blankRows(Math.max(0, INITIAL_ROWS - savedRows.length))];
}

export function RitualProceedingPage() {
  const { person, loading: permissionLoading } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "ritual");
  const [proceedings, setProceedings] = useState<RitualProceeding[]>([]);
  const [hrRecords, setHrRecords] = useState<HrRecord[]>([]);
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [settings, setSettings] = useState<RitualDataSettings>({ turnOptions: [], singleEntryTurnOptions: [] });
  const [selectedDate, setSelectedDate] = useState("");
  const [dialogMode, setDialogMode] = useState<"view" | "edit">("view");
  const [calendarCursor, setCalendarCursor] = useState(() => new Date());
  const [rows, setRows] = useState<RitualProceedingRow[]>(blankRows);
  const [personQueries, setPersonQueries] = useState<Record<number, string>>({});
  const [openPersonRow, setOpenPersonRow] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(calendarCursor));
    const end = endOfWeek(endOfMonth(calendarCursor));
    const days: Date[] = [];
    for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
    return days;
  }, [calendarCursor]);

  const people = useMemo<RitualPerson[]>(() => {
    const hr: RitualPerson[] = hrRecords
      .filter((item) => item.active !== false)
      .map((item) => ({
        id: item.id,
        type: "HR" as const,
        name: [item.firstName, item.fatherName, item.surname].filter(Boolean).join(" "),
        detail: item.category || item.occupation || "HR",
      }))
      .filter((item) => item.name);
    const student: RitualPerson[] = students
      .filter((item) => item.status !== "Not Active" && item.status !== "TC")
      .map((item) => ({
        id: item.id,
        type: "Student" as const,
        name: [item.firstName, item.middleName, item.lastName].filter(Boolean).join(" "),
        detail: item.recClass || item.schoolClass || "Student",
      }))
      .filter((item) => item.name);
    return [...student, ...hr].sort((a, b) => a.name.localeCompare(b.name));
  }, [hrRecords, students]);

  useEffect(() => subscribeRitualProceedings(setProceedings, setError), []);
  useEffect(() => subscribeStaffDirectory(setHrRecords, setError), []);
  useEffect(() => subscribeLibraryStudents(setStudents, setError), []);
  useEffect(() => subscribeRitualDataSettings(setSettings, setError), []);

  const selectedProceeding = useMemo(
    () => proceedings.find((item) => item.date === selectedDate),
    [proceedings, selectedDate],
  );

  useEffect(() => {
    if (selectedDate) {
      setRows(rowsFor(selectedProceeding));
      setPersonQueries({});
      setOpenPersonRow(null);
    }
    setMessage("");
  }, [selectedDate, selectedProceeding]);

  function updateRow(index: number, field: keyof RitualProceedingRow, value: string) {
    if (field === "turn" && isSingleEntryTurn(value)) {
      const normalizedTurn = value.trim().toLowerCase();
      if (rows.some((row, rowIndex) => rowIndex !== index && row.turn.trim().toLowerCase() === normalizedTurn)) {
        setError(`${value} can only be used once in this proceeding.`);
        return;
      }
    }
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row));
    if (field === "turn") setError("");
  }

  function selectPerson(index: number, selected: RitualPerson) {
    setRows((current) => current.map((row, rowIndex) => {
      if (rowIndex !== index) return row;
      const exists = row.people.some((item) => item.id === selected.id && item.type === selected.type);
      if (exists) return row;
      const selectedPerson = selected.type === "Student"
        ? { id: selected.id, type: selected.type, name: selected.name, detail: selected.detail }
        : { id: selected.id, type: selected.type, name: selected.name };
      return { ...row, people: [...row.people, selectedPerson] };
    }));
    setPersonQueries((current) => ({ ...current, [index]: "" }));
    setOpenPersonRow(index);
  }

  function removePerson(index: number, personIndex: number) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index
      ? { ...row, people: row.people.filter((_, indexInRow) => indexInRow !== personIndex) }
      : row));
  }

  function studentClass(person: RitualProceedingPerson) {
    if (person.type !== "Student") return "";
    const currentRecord = people.find((item) => item.type === "Student" && item.id === person.id);
    const value = person.detail || currentRecord?.detail || "";
    return value === "Student" ? "" : value;
  }

  async function save() {
    if (!canWrite || busy || !selectedDate) return;
    const filledRows = rows.filter((row) => row.people.length > 0 || row.turn.trim() || row.remarks.trim());
    if (!filledRows.length) {
      setError("Add at least one proceeding entry before saving.");
      return;
    }
    const limitedTurns = new Set(settings.singleEntryTurnOptions.map((turn) => turn.trim().toLowerCase()));
    if (limitedTurns.size) {
      const selectedTurns = filledRows.map((row) => row.turn.trim().toLowerCase()).filter((turn) => limitedTurns.has(turn));
      if (new Set(selectedTurns).size !== selectedTurns.length) {
        setError("A turn set to one entry can only be used once in this proceeding.");
        return;
      }
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await saveRitualProceeding({ date: selectedDate, rows: filledRows }, selectedProceeding);
      setMessage(`Proceeding saved for ${displayDate(selectedDate)}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save the ritual proceeding.");
    } finally {
      setBusy(false);
    }
  }

  function openDate(date: Date, mode: "view" | "edit" = "view") {
    setSelectedDate(localDateKey(date));
    setDialogMode(mode);
    setError("");
  }

  function createToday() {
    const today = new Date();
    setCalendarCursor(today);
    openDate(today, "edit");
  }

  const selectedDayRows = rows.filter((row) => row.people.length > 0 || row.turn.trim() || row.remarks.trim());

  function isSingleEntryTurn(turn: string) {
    return settings.singleEntryTurnOptions.some((option) => option.trim().toLowerCase() === turn.trim().toLowerCase());
  }

  function personPicker(row: RitualProceedingRow, index: number) {
    const personQuery = personQueries[index] ?? "";
    const filteredPeople = people.filter((item) => `${item.name} ${item.type} ${item.detail}`.toLowerCase().includes(personQuery.trim().toLowerCase()));
    const availablePeople = filteredPeople.filter((item) => !row.people.some((personItem) => personItem.id === item.id && personItem.type === item.type));

    return <div className="relative">
      {row.people.length > 0 && <div className={`mb-1 flex flex-wrap gap-1 ${canWrite ? "cursor-pointer" : ""}`} onClick={(event) => {
        if (canWrite && event.target === event.currentTarget) removePerson(index, row.people.length - 1);
      }}>
        {row.people.map((item, personIndex) => canWrite ? <button type="button" key={`${item.type || "saved"}-${item.id || personIndex}`} className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-100 bg-blue-50 px-2 py-1 text-left text-xs font-medium text-blue-800 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700" onClick={() => removePerson(index, personIndex)} aria-label={`Remove ${item.name}`} title={`Remove ${item.name}`}>
          <span className="max-w-[220px] break-words">{item.name}{item.type ? ` (${item.type})` : ""}{studentClass(item) ? ` · ${studentClass(item)}` : ""}</span>
          <X size={12} />
        </button> : <span key={`${item.type || "saved"}-${item.id || personIndex}`} className="inline-flex max-w-full items-center gap-1 rounded-full border border-blue-100 bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800">
          <span className="max-w-[220px] break-words">{item.name}{item.type ? ` (${item.type})` : ""}{studentClass(item) ? ` · ${studentClass(item)}` : ""}</span>
        </span>)}
      </div>}
      <input
        aria-label={`Search Student or HR for row ${index + 1}`}
        className="input h-10 w-full px-3 text-sm"
        value={personQuery}
        onChange={(event) => {
          const value = event.target.value;
          setPersonQueries((current) => ({ ...current, [index]: value }));
          setOpenPersonRow(index);
        }}
        onFocus={() => setOpenPersonRow(index)}
        onBlur={() => window.setTimeout(() => setOpenPersonRow((current) => current === index ? null : current), 150)}
        autoComplete="off"
        disabled={!canWrite}
        placeholder={row.people.length ? "Add another name..." : "Search student or HR..."}
      />
      {canWrite && openPersonRow === index && <div className="absolute inset-x-0 top-full z-40 mt-1 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
        {availablePeople.length ? availablePeople.map((item) => <button type="button" key={`${item.type}-${item.id}`} onMouseDown={(event) => event.preventDefault()} onClick={() => selectPerson(index, item)} className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-blue-50">
          <span className="min-w-0"><span className="block truncate font-semibold text-slate-800">{item.name} <span className="text-xs font-normal text-slate-400">({item.type})</span></span><span className="block truncate text-xs text-slate-500">{item.detail}</span></span>
        </button>) : <p className="px-3 py-2 text-xs text-slate-500">No more matching students or HR members found.</p>}
      </div>}
    </div>;
  }

  function removeRow(index: number) {
    setRows((current) => current.length > 1 ? current.filter((_, rowIndex) => rowIndex !== index) : blankRows(1));
    setPersonQueries((current) => Object.fromEntries(Object.entries(current).flatMap(([key, value]) => {
      const rowIndex = Number(key);
      if (rowIndex === index) return [];
      return [[String(rowIndex > index ? rowIndex - 1 : rowIndex), value]];
    })));
    setOpenPersonRow((current) => current === null || current === index ? null : current > index ? current - 1 : current);
  }

  function turnPicker(row: RitualProceedingRow, index: number) {
    return <select aria-label={`Row ${index + 1} turn`} className="input h-10 w-full" value={row.turn || ""} onChange={(event) => updateRow(index, "turn", event.target.value)} disabled={!canWrite}>
      <option value="">Select turn</option>
      {row.turn && !settings.turnOptions.includes(row.turn) && <option value={row.turn}>{row.turn}</option>}
      {settings.turnOptions.map((option) => {
        const usedByAnotherRow = rows.some((otherRow, otherIndex) => otherIndex !== index && otherRow.turn.trim().toLowerCase() === option.trim().toLowerCase());
        return <option key={option} value={option} disabled={isSingleEntryTurn(option) && usedByAnotherRow}>{option}</option>;
      })}
    </select>;
  }

  function remarksField(row: RitualProceedingRow, index: number) {
    return <input aria-label={`Row ${index + 1} remarks`} className="input h-10 w-full px-3 text-sm" value={row.remarks} onChange={(event) => updateRow(index, "remarks", event.target.value)} disabled={!canWrite} />;
  }

  return (
    <AppShell>
      <PageHeader
        title="Ritual Proceeding"
        subtitle="Choose a date to create or review its daily proceeding."
        action={<div className="flex flex-wrap items-center gap-2">
          {canWrite && <button type="button" className="btn-primary" onClick={createToday}><Plus size={16} /> Create</button>}
          <Link href="/portfolio/ritual/data-settings" className="btn-secondary"><Settings2 size={16} /> Settings</Link>
        </div>}
      />

      {!selectedDate && error && <p role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {!selectedDate && message && <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</p>}
      {!permissionLoading && !canWrite && <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Read-only access: Ritual write access is required to save changes.</p>}

      <section className="card p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{format(calendarCursor, "MMMM yyyy")}</h2>
            <p className="mt-1 text-xs text-slate-500">Saved proceedings are marked on the calendar.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary !px-3" onClick={() => setCalendarCursor(new Date())}>Today</button>
            <button type="button" className="btn-icon" onClick={() => setCalendarCursor((current) => subMonths(current, 1))} aria-label="Previous month"><ChevronLeft size={18} /></button>
            <button type="button" className="btn-icon" onClick={() => setCalendarCursor((current) => addMonths(current, 1))} aria-label="Next month"><ChevronRight size={18} /></button>
          </div>
        </div>
        <div className="grid grid-cols-7 border-l border-t border-slate-200">
          {WEEKDAYS.map((day) => <div key={day} className="border-b border-r border-slate-200 bg-slate-50 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-slate-500">{day}</div>)}
          {monthDays.map((day) => {
            const dayKey = localDateKey(day);
            const saved = proceedings.find((item) => item.date === dayKey);
            const selected = selectedDate === dayKey;
            const today = isSameDay(day, new Date());
            return <button type="button" key={dayKey} onClick={() => openDate(day)} className={`relative flex min-h-[64px] flex-col items-center justify-center gap-1 border-b border-r border-slate-200 text-sm transition sm:min-h-[82px] ${!isSameMonth(day, calendarCursor) ? "bg-slate-50/70 text-slate-300" : "bg-white text-slate-700 hover:bg-blue-50"} ${selected ? "z-10 outline outline-2 outline-inset outline-blue-500" : ""}`} aria-label={`${format(day, "EEEE, d MMMM yyyy")}${saved ? ", proceeding saved" : ""}`}>
              <span className={`grid h-8 w-8 place-items-center rounded-full ${today ? "bg-blue-50 font-bold text-blue-700" : ""}`}>{format(day, "d")}</span>
              {saved && <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Saved</span>}
            </button>;
          })}
        </div>
      </section>

      {selectedDate && <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-0 sm:p-5" role="dialog" aria-modal="true" aria-labelledby="ritual-dialog-title" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedDate(""); }}>
        <section className="card flex h-[100dvh] max-h-[100dvh] w-full max-w-7xl flex-col overflow-hidden rounded-none sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-blue-700"><CalendarDays size={15} /> Daily proceeding</div>
            <h2 id="ritual-dialog-title" className="mt-1 text-lg font-bold text-slate-900">{displayDate(selectedDate)}</h2>
          </div>
          <div className="flex items-center gap-3">
            {dialogMode === "view" && canWrite && <button type="button" className="btn-primary hidden sm:inline-flex" onClick={() => setDialogMode("edit")}><Plus size={15} /> {selectedProceeding ? "Edit proceeding" : "Create proceeding"}</button>}
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${selectedProceeding ? "bg-emerald-50 text-emerald-700" : "bg-blue-50 text-blue-700"}`}>{dialogMode === "view" ? selectedProceeding ? "Saved proceeding" : "No proceeding yet" : selectedProceeding ? "Editing saved form" : "New form · one per day"}</span>
            <button type="button" className="btn-icon" aria-label="Close daily proceeding" onClick={() => setSelectedDate("")}><X size={18} /></button>
          </div>
        </div>
        {(error || message) && <div className="shrink-0 space-y-2 px-4 pt-3 sm:px-5">
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
          {message && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</p>}
        </div>}

        {dialogMode === "view" ? <>
        <div className="min-h-0 flex-1 overflow-y-auto pb-24 sm:pb-0">
          {selectedDayRows.length ? <>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[560px] border-collapse text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="w-48 border-b border-slate-200 px-4 py-3">Turn</th>
                    <th className="min-w-[240px] border-b border-slate-200 px-4 py-3">Name</th>
                    <th className="min-w-[220px] border-b border-slate-200 px-4 py-3">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedDayRows.map((row, index) => <tr key={index}>
                    <td className="border-b border-slate-100 px-4 py-3 font-semibold text-slate-700">{row.turn || "—"}</td>
                    <td className="border-b border-slate-100 px-4 py-3 text-slate-700">{row.people.length ? row.people.map((item, personIndex) => <span key={`${item.id || item.name}-${personIndex}`} className="mr-2 inline-block">{item.name}{item.type ? ` (${item.type})` : ""}{studentClass(item) ? ` · ${studentClass(item)}` : ""}</span>) : "—"}</td>
                    <td className="border-b border-slate-100 px-4 py-3 whitespace-pre-wrap text-slate-600">{row.remarks || "—"}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>
            <div className="grid gap-2 p-3 sm:hidden">
              {selectedDayRows.map((row, index) => <article key={index} className="rounded-xl border border-slate-200 p-3">
                <p className="text-sm font-bold text-slate-800">{row.turn || "Turn not set"}</p>
                <p className="mt-2 text-xs font-semibold text-slate-500">Name</p>
                <p className="text-sm text-slate-700">{row.people.length ? row.people.map((item) => `${item.name}${item.type ? ` (${item.type})` : ""}${studentClass(item) ? ` · ${studentClass(item)}` : ""}`).join(", ") : "—"}</p>
                <p className="mt-2 text-xs font-semibold text-slate-500">Remarks</p>
                <p className="whitespace-pre-wrap text-sm text-slate-700">{row.remarks || "—"}</p>
              </article>)}
            </div>
          </> : <p className="p-6 text-center text-sm text-slate-500">No proceeding has been saved for this date.</p>}
        </div>
        {canWrite && <div className="fixed inset-x-0 bottom-0 z-[70] flex shrink-0 justify-end border-t border-slate-100 bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-lg sm:hidden">
          <button type="button" className="btn-primary w-full" onClick={() => setDialogMode("edit")}><Plus size={15} /> {selectedProceeding ? "Edit proceeding" : "Create proceeding"}</button>
        </div>}
        </> : <>
        <div className="min-h-0 flex-1 overflow-y-auto pb-32 sm:pb-0">
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="w-16 border-b border-slate-200 px-3 py-3 text-center">S.no</th>
                <th className="w-48 border-b border-slate-200 px-3 py-3">Turn</th>
                <th className="min-w-[280px] border-b border-slate-200 px-3 py-3">Name of Student / HR or any</th>
                <th className="min-w-[220px] border-b border-slate-200 px-3 py-3">Remarks</th>
                {canWrite && <th className="w-12 border-b border-slate-200 px-2 py-3" aria-label="Remove row" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, index) => <tr key={index} className="group">
                  <td className="border-b border-slate-100 bg-slate-50/60 px-3 py-1 text-center font-semibold text-slate-500">{index + 1}</td>
                  <td className="border-b border-slate-100 p-2">{turnPicker(row, index)}</td>
                  <td className="border-b border-slate-100 p-2">{personPicker(row, index)}</td>
                  <td className="border-b border-slate-100 p-2">{remarksField(row, index)}</td>
                  {canWrite && <td className="border-b border-slate-100 px-2 text-center"><button type="button" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 focus:opacity-100" onClick={() => removeRow(index)} aria-label={`Remove row ${index + 1}`} title="Remove row"><Trash2 size={15} /></button></td>}
                </tr>)}
            </tbody>
          </table>
        </div>

        <div className="grid gap-3 p-3 lg:hidden">
          {rows.map((row, index) => <article key={index} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">TURN {index + 1}</p>
              {canWrite && <button type="button" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600" onClick={() => removeRow(index)} aria-label={`Remove row ${index + 1}`}><Trash2 size={15} /></button>}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <label className="flex min-w-0 flex-col gap-1"><span className="text-xs font-semibold text-slate-600">Turn</span>{turnPicker(row, index)}</label>
              <label className="flex min-w-0 flex-col gap-1"><span className="text-xs font-semibold text-slate-600">Remarks</span>{remarksField(row, index)}</label>
              <label className="col-span-2 flex min-w-0 flex-col gap-1"><span className="text-xs font-semibold text-slate-600">Name of Student / HR or any</span>{personPicker(row, index)}</label>
            </div>
          </article>)}
        </div>
        </div>

        {canWrite && <div className="fixed inset-x-0 bottom-0 z-[70] flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-lg sm:sticky sm:inset-auto sm:z-10 sm:w-auto sm:shadow-none">
          <button type="button" className="btn-secondary" onClick={() => setRows((current) => [...current, { ...EMPTY_ROW }])}><Plus size={15} /> Add row</button>
          <div className="flex flex-wrap items-center gap-3">
            {!settings.turnOptions.length && <Link href="/portfolio/ritual/data-settings" className="text-sm font-medium text-blue-700 hover:underline">Add Turn options in Settings</Link>}
            <button type="button" className="btn-primary" disabled={busy} onClick={() => void save()}><Save size={16} /> {busy ? "Saving..." : selectedProceeding ? "Update proceeding" : "Save proceeding"}</button>
          </div>
        </div>}
        {!canWrite && <div className="shrink-0 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">{selectedDayRows.length} entries</div>}
        </>}
        </section>
      </div>}
    </AppShell>
  );
}
