"use client";

import { useState } from "react";
import { portfolioSections } from "@/lib/portfolio-sections";
import { AccessRights } from "@/lib/data";

export function AccessRightsFields({ defaults }: { defaults?: AccessRights }) {
  const [allReadOnly, setAllReadOnly] = useState(Boolean(defaults?.allReadOnly));

  return (
    <fieldset className="space-y-3 rounded-xl border bg-slate-50 p-4 sm:col-span-2">
      <legend className="px-1 text-sm font-bold text-slate-900">Access Rights</legend>
      <label className="flex items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 p-3">
        <span><span className="block text-sm font-semibold">View Everything (Read Only)</span><span className="block text-[11px] text-slate-600">Allow viewing every portfolio, Events, Curriculum and Observations. This account cannot edit.</span></span>
        <input name="access-all-read-only" type="checkbox" checked={allReadOnly} onChange={(event) => setAllReadOnly(event.target.checked)} className="h-5 w-5 shrink-0" />
      </label>
      {allReadOnly && <p className="rounded-lg bg-white p-3 text-xs font-medium text-blue-800">All individual access settings below are overridden while this option is on.</p>}
      <label className={`flex items-center justify-between rounded-lg border bg-white p-3 ${allReadOnly ? "opacity-50" : ""}`}><span><span className="block text-sm font-semibold">Events</span><span className="block text-[11px] text-slate-500">View, create and edit events</span></span><input name="access-events" type="checkbox" defaultChecked={Boolean(defaults?.events)} disabled={allReadOnly} className="h-5 w-5" /></label>
      <label className={`flex items-center justify-between rounded-lg border bg-white p-3 ${allReadOnly ? "opacity-50" : ""}`}><span><span className="block text-sm font-semibold">Academic</span><span className="block text-[11px] text-slate-500">Curriculum and Observations</span></span><input name="access-academic" type="checkbox" defaultChecked={Boolean(defaults?.academic)} disabled={allReadOnly} className="h-5 w-5" /></label>
      <label className={`flex items-center justify-between rounded-lg border bg-white p-3 ${allReadOnly ? "opacity-50" : ""}`}><span><span className="block text-sm font-semibold">Approve Admissions</span><span className="block text-[11px] text-slate-500">Only effective for Headteacher or Assistant Headteacher</span></span><input name="access-approve-admissions" type="checkbox" defaultChecked={Boolean(defaults?.approveAdmissions)} disabled={allReadOnly} className="h-5 w-5" /></label>
      <div className={allReadOnly ? "pointer-events-none opacity-50" : ""}>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Portfolio Access</p><div className="flex gap-2"><button type="button" disabled={allReadOnly} className="text-[11px] font-semibold text-primary disabled:opacity-50" onClick={event => event.currentTarget.closest("fieldset")?.querySelectorAll<HTMLSelectElement>('select[name^="portfolio-mode-"]').forEach(input => input.value = "write")}>Set All Write</button><button type="button" disabled={allReadOnly} className="text-[11px] font-semibold text-slate-500 disabled:opacity-50" onClick={event => event.currentTarget.closest("fieldset")?.querySelectorAll<HTMLSelectElement>('select[name^="portfolio-mode-"]').forEach(input => input.value = "none")}>Clear</button></div></div>
        <div className="grid gap-2 sm:grid-cols-2">{portfolioSections.map(item => { const current = defaults?.portfolioPermissions?.[item.slug] || (defaults?.portfolios?.[item.slug] ? "write" : "none"); return <label key={item.slug} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2.5 text-sm"><span className="min-w-0 flex-1 break-words">{item.title}</span><select name={`portfolio-mode-${item.slug}`} defaultValue={current} disabled={allReadOnly} className="max-w-[58%] shrink rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold disabled:bg-slate-100"><option value="none">No Access</option><option value="read">Read Only</option><option value="write">Read &amp; Write</option></select></label>; })}</div>
      </div>
      <p className="text-[11px] text-slate-500">Lead accounts receive full administrator access. The all read only option applies to non-Lead accounts.</p>
    </fieldset>
  );
}

export function accessRightsFromForm(form: FormData, lead = false): AccessRights {
  if (!lead && form.get("access-all-read-only") === "on") return { allReadOnly: true, academic: false, events: false, approveAdmissions: false, portfolios: {}, portfolioPermissions: {} };
  const portfolioPermissions = Object.fromEntries(portfolioSections.map(item => [item.slug, String(form.get(`portfolio-mode-${item.slug}`) || "none")]).filter(([, mode]) => mode !== "none")) as Record<string, "read" | "write">;
  return { allReadOnly: false, events: form.get("access-events") === "on", academic: form.get("access-academic") === "on", approveAdmissions: form.get("access-approve-admissions") === "on", portfolios: Object.fromEntries(Object.entries(portfolioPermissions).map(([slug, mode]) => [slug, mode === "write"]).filter(([, enabled]) => enabled)), portfolioPermissions };
}
