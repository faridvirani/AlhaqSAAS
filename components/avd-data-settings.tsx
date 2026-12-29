"use client";

import { FormEvent, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { defaultAvdBookingOf, defaultAvdClassSections, AvdDataSettings } from "@/lib/data";
import {
  saveAvdDataSettings,
  subscribeAvdDataSettings,
} from "@/lib/realtime-data";
import { hasPortfolioWriteAccess, useCurrentPerson } from "@/lib/use-current-person";

export function AvdDataSettingsPanel() {
  const { person } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "avd");
  const [settings, setSettings] = useState<AvdDataSettings>({ bookingOf: defaultAvdBookingOf, classSection: defaultAvdClassSections });
  const [value, setValue] = useState("");
  const [classValue, setClassValue] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => subscribeAvdDataSettings(setSettings, setMessage), []);

  async function persist(next: AvdDataSettings) {
    setBusy(true);
    setMessage("");
    try {
      await saveAvdDataSettings(next);
      setSettings(next);
      setMessage("AVD data settings saved.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Unable to save AVD settings.");
    } finally {
      setBusy(false);
    }
  }

  function addBookingOf(event: FormEvent) {
    event.preventDefault();
    const nextValue = value.trim();
    if (!canWrite || !nextValue || settings.bookingOf.some((item) => item.toLowerCase() === nextValue.toLowerCase())) return;
    void persist({ ...settings, bookingOf: [...settings.bookingOf, nextValue].sort((a, b) => a.localeCompare(b)) });
    setValue("");
  }

  function addClassSection(event: FormEvent) {
    event.preventDefault();
    const nextValue = classValue.trim();
    if (!canWrite || !nextValue || settings.classSection.some((item) => item.toLowerCase() === nextValue.toLowerCase())) return;
    void persist({ ...settings, classSection: [...settings.classSection, nextValue].sort((a, b) => a.localeCompare(b)) });
    setClassValue("");
  }

  return (
    <section className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <div><h2 className="text-lg font-bold text-slate-900">Booking of dropdown</h2><p className="mt-1 text-sm text-slate-500">Manage the locations shown on the AVD Requisition Form.</p></div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-primary">AVD</span>
      </div>
      {!canWrite && <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Read-only access: AVD write access is required to change this list.</p>}
      {message && <p className="mt-4 rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700">{message}</p>}
      {canWrite && <form onSubmit={addBookingOf} className="mt-5 flex gap-2"><input value={value} onChange={(event) => setValue(event.target.value)} className="input" placeholder="e.g. Prayer Hall" /><button disabled={busy} className="btn-primary shrink-0"><Plus size={15} /> Add</button></form>}
      <div className="mt-5 divide-y overflow-hidden rounded-xl border">{settings.bookingOf.map((item) => <div key={item} className="flex items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-800"><span>{item}</span>{canWrite && <button type="button" onClick={() => void persist({ ...settings, bookingOf: settings.bookingOf.filter((entry) => entry !== item) })} className="grid h-8 w-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" aria-label={`Delete ${item}`}><Trash2 size={15} /></button>}</div>)}</div>

      <div className="mt-8 border-t border-slate-100 pt-6">
        <h3 className="font-bold text-slate-900">Class / Section dropdown</h3>
        <p className="mt-1 text-sm text-slate-500">Manage the classes shown on the AVD Requisition Form.</p>
        {canWrite && <form onSubmit={addClassSection} className="mt-4 flex gap-2"><input value={classValue} onChange={(event) => setClassValue(event.target.value)} className="input" placeholder="e.g. KG-I" /><button disabled={busy} className="btn-primary shrink-0"><Plus size={15} /> Add</button></form>}
        <div className="mt-4 divide-y overflow-hidden rounded-xl border">{settings.classSection.map((item) => <div key={item} className="flex items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-800"><span>{item}</span>{canWrite && <button type="button" onClick={() => void persist({ ...settings, classSection: settings.classSection.filter((entry) => entry !== item) })} className="grid h-8 w-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" aria-label={`Delete ${item}`}><Trash2 size={15} /></button>}</div>)}</div>
      </div>
    </section>
  );
}
