"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Plus, Save, X } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import { AccessTabs } from "@/components/access-tabs";
import { AccessDataSettings, defaultAccessDataSettings } from "@/lib/data";
import { saveAccessDataSettings, subscribeAccessDataSettings } from "@/lib/realtime-data";
import { hasPortfolioWriteAccess, useCurrentPerson } from "@/lib/use-current-person";

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const quarters = [
  { id: "q1", label: "Quarter 1" },
  { id: "q2", label: "Quarter 2" },
  { id: "q3", label: "Quarter 3" },
  { id: "q4", label: "Quarter 4" },
] as const;

function quarterMonths(firstMonth: number, quarterIndex: number) {
  return Array.from({ length: 3 }, (_, offset) => months[(firstMonth - 1 + quarterIndex * 3 + offset) % 12]);
}

function DropdownOptionsEditor({ label, options, disabled, onChange }: { label: string; options: string[]; disabled: boolean; onChange: (options: string[]) => void }) {
  const [draft, setDraft] = useState("");
  function addOption() {
    const value = draft.trim();
    if (!value || options.some((option) => option.toLowerCase() === value.toLowerCase())) return;
    onChange([...options, value]);
    setDraft("");
  }
  return <div>
    <label className="label">{label}</label>
    <div className="flex gap-2"><input className="input" value={draft} disabled={disabled} placeholder={`Add ${label.toLowerCase()} option`} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addOption(); } }} /><button type="button" className="btn-secondary shrink-0" disabled={disabled || !draft.trim()} onClick={addOption}><Plus size={15} />Add</button></div>
    <div className="mt-2 flex flex-wrap gap-2">{options.map((option) => <span key={option} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">{option}{!disabled && <button type="button" aria-label={`Remove ${option}`} className="rounded-full p-0.5 hover:bg-slate-200" onClick={() => onChange(options.filter((item) => item !== option))}><X size={12} /></button>}</span>)}</div>
  </div>;
}

export function AccessDataSettingsPage() {
  const { person } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "access");
  const [settings, setSettings] = useState<AccessDataSettings>(defaultAccessDataSettings);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const totalRequiredHours = Object.values(settings.quarterlyRequiredHours).reduce((total, hours) => total + (Number(hours) || 0), 0);

  useEffect(() => subscribeAccessDataSettings(setSettings, (error) => setMessage(`Could not load Access settings: ${error}`)), []);

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      await saveAccessDataSettings(settings);
      setMessage("Quarter attendance settings saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save Access settings.");
    } finally {
      setBusy(false);
    }
  }

  return <AppShell>
    <PageHeader title="Access Data Settings" subtitle="Set quarterly attendance hour requirements and the quarter month schedule." />
    <AccessTabs activeTab="settings" />
    <section className="card p-4 sm:p-5">
      <div className="flex items-center gap-2"><CalendarDays size={18} className="text-primary" /><h2 className="font-bold text-slate-900">Quarter Attendance Requirements</h2></div>
      <p className="mt-1 text-sm text-slate-500">Set the required attendance hours for each quarter. Each quarter is three months.</p>
      <div className="mt-4 max-w-md">
        <label className="label" htmlFor="q1-start-month">Quarter 1 start month</label>
        <select id="q1-start-month" className="input" value={settings.firstQuarterStartMonth} disabled={!canWrite} onChange={(event) => setSettings((current) => ({ ...current, firstQuarterStartMonth: Number(event.target.value) }))}>
          {months.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}
        </select>
        <p className="mt-1 text-xs text-slate-500">The next three quarters fill automatically in consecutive three-month blocks.</p>
      </div>
      <div className="mt-5 overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Quarter</th><th className="px-4 py-3">Months</th><th className="w-48 px-4 py-3">Required hours</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{quarters.map((quarter, index) => <tr key={quarter.id}>
            <th className="px-4 py-3 font-semibold text-slate-800">{quarter.label}</th>
            <td className="px-4 py-3 text-slate-600">{quarterMonths(settings.firstQuarterStartMonth, index).join(" · ")}</td>
            <td className="px-4 py-3"><label className="flex max-w-36 items-center gap-2"><input className="input !py-2" type="number" min="0" step="0.5" aria-label={`${quarter.label} required attendance hours`} value={settings.quarterlyRequiredHours[quarter.id]} disabled={!canWrite} onChange={(event) => setSettings((current) => ({ ...current, quarterlyRequiredHours: { ...current.quarterlyRequiredHours, [quarter.id]: Math.max(0, Number(event.target.value) || 0) } }))} /><span className="text-slate-500">hr</span></label></td>
          </tr>)}</tbody>
        </table>
      </div>
      <div className="mt-4 flex items-center justify-between rounded-xl bg-blue-50 px-4 py-3 text-sm"><span className="font-semibold text-blue-900">Total required per student</span><span className="text-lg font-bold text-blue-800">{Number.isInteger(totalRequiredHours) ? totalRequiredHours : totalRequiredHours.toFixed(1)} hr</span></div>
      <div className="mt-6 border-t border-slate-100 pt-5"><h3 className="font-bold text-slate-900">Student Access dropdown options</h3><p className="mt-1 text-sm text-slate-500">Configure the choices staff can use in the Student Access table.</p><div className="mt-4 grid gap-5 md:grid-cols-2">
        <DropdownOptionsEditor label="Approached?" options={settings.approachOptions} disabled={!canWrite} onChange={(options) => setSettings((current) => ({ ...current, approachOptions: options }))} />
        <DropdownOptionsEditor label="Reasons" options={settings.approachReasonOptions} disabled={!canWrite} onChange={(options) => setSettings((current) => ({ ...current, approachReasonOptions: options }))} />
      </div></div>
      {message && <p role="status" className={`mt-4 rounded-lg p-3 text-sm ${message.includes("Could not") || message.includes("Unable") ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"}`}>{message}</p>}
      {canWrite && <div className="mt-4 flex justify-end"><button type="button" disabled={busy} onClick={() => void save()} className="btn-primary"><Save size={15} />{busy ? "Saving..." : "Save Settings"}</button></div>}
      {!canWrite && <p className="mt-4 text-xs text-slate-500">Read-only access. Ask an Access administrator to grant write access to change these settings.</p>}
    </section>
  </AppShell>;
}
