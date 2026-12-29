"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Search, Users, X } from "lucide-react";
import { Empty } from "@/components/ui";
import { HrRecord } from "@/lib/data";
import { pakistanToday } from "@/lib/pakistan-time";
import { SecureImage } from "@/components/secure-image";
import {
  MisStaffAttendanceEntry,
  MisStaffAttendanceStatus,
  saveMisStaffAttendance,
  subscribeHrRecords,
  subscribeMisStaffAttendance,
} from "@/lib/realtime-data";
import { hasPortfolioAccess, hasPortfolioWriteAccess, useCurrentPerson } from "@/lib/use-current-person";

const personName = (record: HrRecord) =>
  [record.firstName, record.fatherName, record.surname].filter(Boolean).join(" ") || "Unnamed person";
const recordPhoto = (record: HrRecord) => {
  const source = record.photoUrl?.trim();
  const driveId = source?.match(/(?:[?&]id=|\/d\/)([-\w]{10,})/)?.[1];
  return driveId ? `https://drive.google.com/thumbnail?id=${driveId}&sz=w160` : source;
};

export function MisStaffAttendance() {
  const { person, loading: permissionLoading } = useCurrentPerson();
  const canView = hasPortfolioAccess(person, "mis");
  const canWrite = hasPortfolioWriteAccess(person, "mis");
  const today = pakistanToday();
  const [date, setDate] = useState(today);
  const [people, setPeople] = useState<HrRecord[]>([]);
  const [saved, setSaved] = useState<Record<string, MisStaffAttendanceEntry>>({});
  const [draft, setDraft] = useState<Record<string, MisStaffAttendanceStatus | "">>({});
  const [query, setQuery] = useState("");
  const [loadingPeople, setLoadingPeople] = useState(true);
  const [loadingAttendance, setLoadingAttendance] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!canView) return;
    return subscribeHrRecords((rows) => {
      setPeople(rows.filter((record) => record.active));
      setLoadingPeople(false);
    }, (message) => {
      setError(message);
      setLoadingPeople(false);
    });
  }, [canView]);

  useEffect(() => {
    if (!canView) return;
    setLoadingAttendance(true);
    return subscribeMisStaffAttendance(date, (entries) => {
      setSaved(entries);
      setDraft(Object.fromEntries(Object.entries(entries).map(([id, entry]) => [id, entry.status])));
      setLoadingAttendance(false);
    }, (message) => {
      setError(message);
      setLoadingAttendance(false);
    });
  }, [canView, date]);

  const roster = useMemo(() => people
    .filter((record) => `${personName(record)} ${record.category} ${record.occupation} ${record.contactNumber} ${record.email}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((left, right) => personName(left).localeCompare(personName(right), undefined, { sensitivity: "base" })), [people, query]);
  const presentCount = people.filter((record) => draft[record.id] === "Present").length;
  const absentCount = people.filter((record) => draft[record.id] === "Absent").length;
  const markedCount = presentCount + absentCount;
  const changedIds = [...new Set([...Object.keys(saved), ...Object.keys(draft)])].filter((id) => (draft[id] || "") !== (saved[id]?.status || ""));

  async function saveAttendance() {
    if (!canWrite || date > today || !changedIds.length) return;
    const changes: Record<string, { personName: string; category: string; status: MisStaffAttendanceStatus } | null> = {};
    changedIds.forEach((id) => {
      const status = draft[id];
      if (!status) {
        changes[id] = null;
        return;
      }
      const record = people.find((item) => item.id === id);
      const existing = saved[id];
      changes[id] = {
        personName: record ? personName(record) : existing?.personName || "Unnamed person",
        category: record?.category || existing?.category || "",
        status,
      };
    });
    try {
      setSaving(true);
      setError("");
      setNotice("");
      await saveMisStaffAttendance(date, changes);
      const now = Date.now();
      setSaved((current) => {
        const next = { ...current };
        Object.entries(changes).forEach(([id, entry]) => {
          if (!entry) delete next[id];
          else next[id] = { ...entry, personId: id, attendanceDate: now, updatedAt: now, markedBy: person?.authUid || "" };
        });
        return next;
      });
      setNotice(`Saved ${changedIds.length} attendance record${changedIds.length === 1 ? "" : "s"} for ${date}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save staff attendance.");
    } finally {
      setSaving(false);
    }
  }

  if (permissionLoading) return <p className="text-sm text-slate-500">Checking MIS access...</p>;
  if (!canView) return <section className="card p-6 text-sm text-slate-600">MIS portfolio access is required to view staff attendance.</section>;

  return <section className="card overflow-hidden">
    <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><Users size={19} /></span>
        <div><h2 className="font-bold text-slate-900">Teacher &amp; Other Attendance</h2><p className="text-xs text-slate-500">Active teachers and other staff from Registration Data.</p></div>
      </div>
      <label className="w-full sm:w-auto"><span className="label">Attendance date</span><input type="date" className="input h-10 sm:w-48" value={date} max={today} onChange={(event) => { setDate(event.target.value); setNotice(""); }} aria-label="Attendance date" /></label>
    </header>

    <div className="grid grid-cols-3 gap-2 border-b border-slate-100 p-4 sm:gap-3">
      <div className="rounded-xl bg-slate-50 p-3"><p className="text-lg font-bold text-slate-900">{people.length}</p><p className="text-xs text-slate-500">Active staff</p></div>
      <div className="rounded-xl bg-emerald-50 p-3"><p className="text-lg font-bold text-emerald-700">{presentCount}</p><p className="text-xs text-emerald-700">Present</p></div>
      <div className="rounded-xl bg-rose-50 p-3"><p className="text-lg font-bold text-rose-700">{absentCount}</p><p className="text-xs text-rose-700">Absent</p></div>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
      <label className="relative block w-full sm:max-w-sm"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className="input h-10 w-full pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search teachers and staff..." aria-label="Search staff" /></label>
      <div className="text-xs text-slate-500">{markedCount} of {people.length} marked</div>
    </div>

    {error && <p role="alert" className="m-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
    {notice && <p role="status" className="m-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
    {loadingPeople || loadingAttendance ? <p className="p-6 text-sm text-slate-500">Loading staff attendance...</p> : roster.length ? <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Teacher / staff</th><th className="px-4 py-3">Registration category</th><th className="px-4 py-3">Attendance</th></tr></thead>
        <tbody className="divide-y divide-slate-100">
          {roster.map((record) => {
            const name = personName(record);
            const photo = recordPhoto(record);
            const status = draft[record.id] || "";
            const initials = name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("") || "S";
            return <tr key={record.id} className="hover:bg-slate-50/70">
              <td className="px-4 py-3"><div className="flex items-center gap-3"><span className="relative grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-blue-50 text-xs font-bold text-blue-700">{initials}{photo && <SecureImage src={photo} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} />}</span><div className="min-w-0"><p className="font-semibold text-slate-900">{name}</p><p className="truncate text-xs text-slate-500">{record.occupation || "Staff"}</p></div></div></td>
              <td className="px-4 py-3 text-slate-600">{record.category || "Staff"}</td>
              <td className="px-4 py-3"><div className="flex items-center gap-1.5"><button type="button" disabled={!canWrite || date > today} aria-pressed={status === "Present"} onClick={() => setDraft((current) => ({ ...current, [record.id]: "Present" }))} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold ${status === "Present" ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-200 text-slate-600 hover:bg-emerald-50"}`}><Check size={14} />Present</button><button type="button" disabled={!canWrite || date > today} aria-pressed={status === "Absent"} onClick={() => setDraft((current) => ({ ...current, [record.id]: "Absent" }))} className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold ${status === "Absent" ? "border-rose-600 bg-rose-600 text-white" : "border-slate-200 text-slate-600 hover:bg-rose-50"}`}><X size={14} />Absent</button>{status && <button type="button" disabled={!canWrite || date > today} onClick={() => setDraft((current) => ({ ...current, [record.id]: "" }))} className="rounded-lg px-2 py-2 text-xs text-slate-500 hover:bg-slate-100">Clear</button>}</div></td>
            </tr>;
          })}
        </tbody>
      </table>
    </div> : <div className="p-6"><Empty text={query.trim() ? "No staff match your search." : "No active Registration Data records found."} /></div>}

    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 p-4">
      {!canWrite && <p className="text-xs text-slate-500">Read-only access. Ask a MIS administrator for write access to record attendance.</p>}
      <button type="button" onClick={() => void saveAttendance()} disabled={!canWrite || !changedIds.length || saving || date > today || loadingPeople || loadingAttendance} className="btn-primary ml-auto disabled:opacity-50">{saving ? "Saving..." : `Save attendance${changedIds.length ? ` (${changedIds.length})` : ""}`}</button>
    </footer>
  </section>;
}
