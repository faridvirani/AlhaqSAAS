"use client";

import { FormEvent, KeyboardEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, Settings2, Trash2, X } from "lucide-react";
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, startOfMonth, startOfWeek, subMonths } from "date-fns";
import { AppShell } from "@/components/sidebar";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { AvdBooking } from "@/lib/data";
import {
  deleteAvdBooking,
  saveAvdBooking,
  subscribeAvdDataSettings,
  subscribeAvdBookings,
  subscribeStaffDirectory,
} from "@/lib/realtime-data";
import {
  hasPortfolioWriteAccess,
  useCurrentPerson,
} from "@/lib/use-current-person";

const serviceSuggestions = [
  "Sound System",
  "Mic Service",
  "Projector",
  "LED Screen",
  "Laptop",
  "Chairs",
  "Tables",
  "Carpet",
  "Water",
  "Refreshments",
  "Photography",
  "Transport",
];

const emptyBooking = {
  dateOfRequest: new Date().toISOString().slice(0, 10),
  dateOfExecution: "",
  executionPhase: "Pre-Execution",
  task: "",
  requiredServices: [],
  bookingOf: "",
  bookingDescription: "",
  numberOrPrints: "",
  requestedBy: "",
  domain: "",
  portfolioTeacher: "",
  classSection: "",
  otherDetails: "",
  serviceProvider: "",
  reportEnteredBy: "",
};

function displayDate(value: string) {
  if (!value) return "—";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-PK", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function bookingStatus(dateOfExecution: string) {
  if (!dateOfExecution) return "Pending" as const;
  return dateOfExecution < format(new Date(), "yyyy-MM-dd") ? "Done" as const : "Pending" as const;
}

function getText(form: FormData, name: string) {
  return String(form.get(name) || "").trim();
}

export function AvdBookings() {
  const path = usePathname();
  const { person, loading: permissionLoading } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "avd");
  const [items, setItems] = useState<AvdBooking[]>([]);
  const [bookingOptions, setBookingOptions] = useState<string[]>([]);
  const [classOptions, setClassOptions] = useState<string[]>([]);
  const [hrNames, setHrNames] = useState<string[]>([]);
  const [requesterQuery, setRequesterQuery] = useState("");
  const [requesterOpen, setRequesterOpen] = useState(false);
  const [services, setServices] = useState<string[]>([]);
  const [serviceTag, setServiceTag] = useState("");
  const [editing, setEditing] = useState<AvdBooking | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<AvdBooking | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "month">("month");
  const [calendarCursor, setCalendarCursor] = useState(new Date());

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(calendarCursor));
    const end = endOfWeek(endOfMonth(calendarCursor));
    const days: Date[] = [];
    for (let day = start; day <= end; day = addDays(day, 1)) days.push(day);
    return days;
  }, [calendarCursor]);

  const bookingsForDate = (date: Date) =>
    items.filter((item) => item.dateOfExecution && isSameDay(new Date(`${item.dateOfExecution}T00:00:00`), date));

  useEffect(() => {
    return subscribeAvdBookings(setItems, setError);
  }, []);
  useEffect(() => subscribeAvdDataSettings((settings) => { setBookingOptions(settings.bookingOf); setClassOptions(settings.classSection); }, setError), []);
  useEffect(() => subscribeStaffDirectory((records) => setHrNames(records.map((record) => {
    const name = [record.firstName, record.fatherName, record.surname].filter(Boolean).join(" ");
    return name ? [record.category, name].filter(Boolean).join(" — ") : "";
  }).filter(Boolean).sort((a, b) => a.localeCompare(b))), setError), []);

  function openCreate() {
    setEditing(null);
    setServices([]);
    setServiceTag("");
    setRequesterQuery("");
    setRequesterOpen(false);
    setError("");
    setViewMode("month");
    setFormOpen(true);
  }

  function openCalendar() {
    setEditing(null);
    setFormOpen(false);
    setViewMode("month");
  }

  function openEdit(item: AvdBooking) {
    setEditing(item);
    setServices(item.requiredServices?.length ? item.requiredServices : item.task ? [item.task] : []);
    setServiceTag("");
    setRequesterQuery(item.requestedBy || "");
    setRequesterOpen(false);
    setError("");
    setFormOpen(true);
  }

  function addService(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter" || !serviceTag.trim()) return;
    event.preventDefault();
    const value = serviceTag.trim();
    if (!services.includes(value)) setServices((current) => [...current, value]);
    setServiceTag("");
  }

  const requesterOptions = [...new Set([...hrNames, ...(editing?.requestedBy ? [editing.requestedBy] : [])])];
  const filteredRequesters = requesterOptions.filter((name) =>
    name.toLowerCase().includes(requesterQuery.trim().toLowerCase()),
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite) {
      setError("AVD write access is required to save a booking.");
      return;
    }
    if (services.length === 0) {
      setError("Add at least one resource or task before saving.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const dateOfRequest = getText(form, "dateOfRequest");
    const date = dateOfRequest ? new Date(`${dateOfRequest}T00:00:00`) : null;
    try {
      setBusy(true);
      setError("");
      await saveAvdBooking(
        {
          dateOfRequest,
          dateOfExecution: getText(form, "dateOfExecution"),
          year: date && !Number.isNaN(date.getTime()) ? date.getFullYear() : 0,
          month: date && !Number.isNaN(date.getTime()) ? date.getMonth() + 1 : 0,
          executionPhase: "",
          task: services.join(" · "),
          requiredServices: services,
          bookingOf: getText(form, "bookingOf"),
          bookingDescription: "",
          numberOrPrints: "",
          requestedBy: getText(form, "requestedBy"),
          domain: "",
          portfolioTeacher: "",
          classSection: getText(form, "classSection"),
          otherDetails: getText(form, "otherDetails"),
          serviceProvider: getText(form, "serviceProvider"),
          reportEnteredBy: "",
        },
        editing?.id,
      );
      setFormOpen(false);
      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save AVD requisition.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: AvdBooking) {
    if (!canWrite || !window.confirm(`Delete the AVD requisition for “${item.bookingDescription || item.task}”?`)) return;
    try {
      setError("");
      await deleteAvdBooking(item.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete AVD requisition.");
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="AVD Requisition Form"
        subtitle="Submit and manage AVD setup, booking, printing, and service requests."
        action={<div className="flex flex-wrap gap-2"><Link href="/portfolio/avd/data-settings" className={path === "/portfolio/avd/data-settings" ? "btn-primary" : "btn-secondary"}><Settings2 size={15} /> Data settings</Link>{canWrite && <><button type="button" onClick={openCalendar} className={formOpen ? "btn-secondary" : "btn-primary"}><CalendarDays size={15} /> Calendar</button><button type="button" onClick={openCreate} className={formOpen ? "btn-primary" : "btn-secondary"}><Plus size={16} /> Add requisition</button></>}</div>}
      />

      {permissionLoading ? (
        <p className="text-sm text-slate-500">Checking AVD access...</p>
      ) : !person ? (
        <section className="card p-6"><Empty text="Your account could not be loaded." /></section>
      ) : (
        <>
          {!canWrite && <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">You have read-only access to AVD requisitions.</div>}
          {formOpen && canWrite && (
            <form key={editing?.id || "new"} onSubmit={submit} className="card mb-5 grid gap-4 p-5 sm:grid-cols-2">
              <div className="sm:col-span-2 flex items-center justify-between border-b border-slate-100 pb-3">
                <div><h2 className="text-lg font-bold text-slate-900">{editing ? "Edit AVD requisition" : "Add AVD requisition"}</h2><p className="mt-1 text-xs text-slate-500">All fields below match the Daily Update sheet.</p></div>
                <button type="button" onClick={() => setFormOpen(false)} className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500" aria-label="Close form"><X size={16} /></button>
              </div>
              <label><span className="label">Date of Request *</span><input name="dateOfRequest" type="date" required className="input" defaultValue={editing?.dateOfRequest || emptyBooking.dateOfRequest} /></label>
              <label><span className="label">Date of Execution / Deadline *</span><input name="dateOfExecution" type="date" required className="input" defaultValue={editing?.dateOfExecution || emptyBooking.dateOfExecution} /></label>
              <div className="sm:col-span-2">
                <span className="label">Resources / Task *</span>
                <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2">
                  {services.map((service) => (
                    <span className="chip" key={service}>
                      {service}
                      <button type="button" onClick={() => setServices(services.filter((item) => item !== service))} aria-label={`Remove ${service}`}>
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                  <input value={serviceTag} onChange={(event) => setServiceTag(event.target.value)} onKeyDown={addService} className="min-w-36 flex-1 border-0 px-2 py-1 text-sm outline-none" placeholder="Add a service and press Enter..." />
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {serviceSuggestions.filter((service) => !services.includes(service)).map((service) => (
                    <button type="button" key={service} onClick={() => setServices([...services, service])} className="shrink-0 whitespace-nowrap text-xs text-primary hover:underline">+ {service}</button>
                  ))}
                </div>
              </div>
              <label><span className="label">Booking of</span><select name="bookingOf" className="input" defaultValue={editing?.bookingOf || emptyBooking.bookingOf}><option value="">Select booking location</option>{bookingOptions.map((option) => <option key={option}>{option}</option>)}</select></label>
              <label className="relative"><span className="label">Requested by (Name) *</span><input name="requestedBy" required autoComplete="off" className="input" placeholder="Search HR member by name" value={requesterQuery} onChange={(event) => { setRequesterQuery(event.target.value); setRequesterOpen(true); }} onFocus={() => setRequesterOpen(true)} onBlur={() => window.setTimeout(() => setRequesterOpen(false), 150)} />{requesterOpen && <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">{filteredRequesters.length ? filteredRequesters.map((name) => <button type="button" key={name} onMouseDown={(event) => event.preventDefault()} onClick={() => { setRequesterQuery(name); setRequesterOpen(false); }} className="block w-full rounded-lg px-3 py-2 text-left text-xs text-slate-700 hover:bg-blue-50 hover:text-primary">{name}</button>) : <p className="px-3 py-2 text-xs text-slate-500">No HR member found.</p>}</div>}</label>
              <label><span className="label">Class / Section</span><select name="classSection" className="input" defaultValue={editing?.classSection || emptyBooking.classSection}><option value="">Select class / section</option>{classOptions.map((option) => <option key={option}>{option}</option>)}</select></label>
              <label><span className="label">AVD Service Provider</span><input name="serviceProvider" className="input" defaultValue={editing?.serviceProvider || emptyBooking.serviceProvider} /></label>
              <label className="sm:col-span-2"><span className="label">Brief the Event if needed</span><textarea name="otherDetails" className="input min-h-20" placeholder="Brief the event if needed" defaultValue={editing?.otherDetails || emptyBooking.otherDetails} /></label>
              {error && <p className="sm:col-span-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
              <div className="sm:col-span-2 flex justify-end gap-3"><button type="button" onClick={() => setFormOpen(false)} className="btn-secondary">Cancel</button><button disabled={busy} className="btn-primary">{busy ? "Saving..." : editing ? "Update requisition" : "Save requisition"}</button></div>
            </form>
          )}

          {error && !formOpen && <p className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
          {!formOpen && <section className={`card overflow-hidden ${viewMode === "month" ? "[&>div:nth-child(2)]:hidden" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><div><h2 className="font-bold text-slate-900">Daily Update</h2><p className="mt-1 text-xs text-slate-500">{items.length} booking{items.length === 1 ? "" : "s"}</p></div><div className="flex items-center gap-2"><div className="flex rounded-lg bg-slate-100 p-1"><button type="button" onClick={() => { setFormOpen(false); setViewMode("month"); }} className="rounded-md bg-white px-3 py-1.5 text-xs font-semibold text-primary shadow-sm"><CalendarDays size={14} className="mr-1 inline" />Month</button></div><Badge tone="blue">AVD</Badge></div></div>
            {items.length === 0 ? <Empty text="No AVD requisitions have been added yet." /> : <div className="overflow-x-auto"><table className="min-w-[760px] w-full text-left text-xs"><thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Request</th><th className="px-4 py-3">Deadline</th><th className="px-4 py-3">Resources / Task</th><th className="px-4 py-3">Booking of</th><th className="px-4 py-3">Requested by</th><th className="px-4 py-3">Class / Section</th><th className="px-4 py-3">Provider</th><th className="px-4 py-3">Actions</th></tr></thead><tbody className="divide-y divide-slate-100">{items.map(item => <tr key={item.id} className="align-top"><td className="whitespace-nowrap px-4 py-3">{displayDate(item.dateOfRequest)}<div className="mt-1 text-[10px] text-slate-400">{item.month ? `${item.year}/${item.month}` : ""}</div></td><td className="whitespace-nowrap px-4 py-3">{displayDate(item.dateOfExecution)}</td><td className="max-w-52 px-4 py-3 font-semibold text-slate-800">{item.requiredServices?.length ? item.requiredServices.join(" · ") : item.task || "—"}</td><td className="px-4 py-3">{item.bookingOf || "—"}</td><td className="px-4 py-3">{item.requestedBy || "—"}</td><td className="px-4 py-3">{item.classSection || "—"}</td><td className="px-4 py-3">{item.serviceProvider || "—"}</td><td className="px-4 py-3"><div className="flex gap-2">{canWrite && <><button type="button" onClick={() => openEdit(item)} className="btn-secondary px-2 py-1" aria-label="Edit requisition"><Pencil size={14} /></button><button type="button" onClick={() => void remove(item)} className="btn-secondary px-2 py-1 text-rose-600" aria-label="Delete requisition"><Trash2 size={14} /></button></>}</div></td></tr>)}</tbody></table></div>}
            <div className={viewMode === "list" || formOpen ? "hidden" : ""}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4"><div className="flex items-center gap-2"><button type="button" onClick={() => setCalendarCursor((current) => subMonths(current, 1))} className="btn-secondary !p-2" aria-label="Previous month"><ChevronLeft size={16} /></button><button type="button" onClick={() => setCalendarCursor(new Date())} className="btn-secondary">Today</button><button type="button" onClick={() => setCalendarCursor((current) => addMonths(current, 1))} className="btn-secondary !p-2" aria-label="Next month"><ChevronRight size={16} /></button><span className="ml-1 font-bold text-slate-900">{format(calendarCursor, "MMMM yyyy")}</span></div><span className="text-xs text-slate-500">Deadlines are shown on the execution date.</span></div>
              <div className="overflow-x-auto"><div className="min-w-[700px]"><div className="grid grid-cols-7 border-b">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <div key={day} className="py-3 text-center text-xs font-semibold text-slate-500">{day}</div>)}</div><div className="grid grid-cols-7">{monthDays.map((date) => { const dateBookings = bookingsForDate(date); return <div key={date.toISOString()} className={`min-h-28 border-b border-r p-2 text-xs ${isSameMonth(date, calendarCursor) ? "bg-white" : "bg-slate-50 text-slate-300"}`}><span className={`inline-grid h-6 w-6 place-items-center rounded-full ${isSameDay(date, new Date()) ? "bg-primary text-white" : "font-semibold"}`}>{format(date, "d")}</span><div className="mt-1 space-y-1">{dateBookings.map((item) => <button type="button" key={item.id} onClick={() => setSelectedBooking(item)} className="block w-full truncate rounded-md border border-blue-200 bg-blue-50 px-1.5 py-1 text-left text-[10px] font-semibold text-blue-700 hover:bg-blue-100"><span className="block truncate">{item.bookingOf || "—"}</span><span className="block truncate">{item.classSection || "—"}</span><span className="block truncate">{item.requestedBy || "—"}</span><span className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[9px] font-semibold ${bookingStatus(item.dateOfExecution) === "Done" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>{bookingStatus(item.dateOfExecution)}</span></button>)}</div></div>; })}</div></div></div>
            </div>
          </section>}
          {selectedBooking && (
            <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4" onClick={() => setSelectedBooking(null)}>
              <section className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
                <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3"><div><h2 className="text-lg font-bold text-slate-900">AVD Requisition Details</h2><p className="mt-1 text-xs text-slate-500">Read-only calendar view</p></div><button type="button" onClick={() => setSelectedBooking(null)} className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500" aria-label="Close details"><X size={16} /></button></div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">{[["Date of Request", displayDate(selectedBooking.dateOfRequest)], ["Date of Execution / Deadline", displayDate(selectedBooking.dateOfExecution)], ["Resources / Task", selectedBooking.requiredServices?.join(" · ") || selectedBooking.task], ["Booking of", selectedBooking.bookingOf], ["Requested by", selectedBooking.requestedBy], ["Class / Section", selectedBooking.classSection], ["AVD Service Provider", selectedBooking.serviceProvider], ["Status", bookingStatus(selectedBooking.dateOfExecution)]].map(([label, value]) => <div key={label} className="rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-semibold text-slate-800">{value || "—"}</p></div>)}</div>
                {selectedBooking.otherDetails && <div className="mt-3 rounded-xl bg-slate-50 p-3"><p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Brief the Event if needed</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{selectedBooking.otherDetails}</p></div>}
                <div className="mt-5 flex justify-end gap-3">{canWrite && <><button type="button" onClick={() => { const booking = selectedBooking; setSelectedBooking(null); openEdit(booking); }} className="btn-primary"><Pencil size={15} /> Edit</button><button type="button" onClick={() => { const booking = selectedBooking; setSelectedBooking(null); void remove(booking); }} className="btn-secondary text-rose-600"><Trash2 size={15} /> Delete</button></>}<button type="button" onClick={() => setSelectedBooking(null)} className="btn-secondary">Close</button></div>
              </section>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
