"use client";

import { useEffect, useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { Empty, PageHeader } from "@/components/ui";
import {
  AvdBooking,
  EventItem,
  eventCreatorLabel,
  PpepSession,
} from "@/lib/data";
import {
  subscribeAvdBookings,
  subscribePublicEvents,
  subscribePpepSessions,
} from "@/lib/realtime-data";
import { hasPortfolioAccess, useCurrentPerson } from "@/lib/use-current-person";

const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
type Filter = "All" | "Events" | "AVD" | "PPEP";
type SelectedItem =
  | { kind: "event"; item: EventItem }
  | { kind: "avd"; item: AvdBooking }
  | { kind: "ppep"; item: PpepSession }
  | null;

const eventDate = (event: EventItem) => new Date(`${event.date}T00:00:00`);
const avdDate = (booking: AvdBooking) =>
  booking.dateOfExecution
    ? new Date(`${booking.dateOfExecution}T00:00:00`)
    : null;
const avdStatus = (booking: AvdBooking) =>
  booking.dateOfExecution &&
  new Date(`${booking.dateOfExecution}T23:59:59`) < new Date()
    ? "Done"
    : "Pending";
const ppepDate = (session: PpepSession) => new Date(`${session.date}T00:00:00`);

function EventPill({
  event,
  onClick,
}: {
  event: EventItem;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={event.title}
      className="block w-full overflow-hidden whitespace-nowrap rounded-md border border-blue-200 bg-blue-50 px-1.5 py-1 text-left text-[10px] font-semibold leading-tight text-blue-700 hover:bg-blue-100"
    >
      {event.title}
      {event.start && ` · ${event.start}`}
    </button>
  );
}

function AvdPill({
  booking,
  onClick,
}: {
  booking: AvdBooking;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full overflow-hidden whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-1 text-left text-[10px] font-semibold leading-tight text-emerald-700 hover:bg-emerald-100"
      title={`Booking: ${booking.bookingOf || "—"} · Class: ${booking.classSection || "—"} · Requested by: ${booking.requestedBy || "—"}`}
    >
      {booking.classSection || "No class"} ·{" "}
      {booking.bookingOf || "Requisition"}
    </button>
  );
}

function PpepPill({
  session,
  onClick,
}: {
  session: PpepSession;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={session.title}
      className="block w-full overflow-hidden whitespace-nowrap rounded-md border border-violet-200 bg-violet-50 px-1.5 py-1 text-left text-[10px] font-semibold leading-tight text-violet-700 hover:bg-violet-100"
    >
      PPEP · {session.title}
    </button>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value?: string | number;
}) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold text-slate-800">
        {value || "—"}
      </dd>
    </div>
  );
}

export default function Calendar() {
  const { person, loading: permissionLoading } = useCurrentPerson();
  const [tab, setTab] = useState<"Month" | "Week" | "Day">("Month");
  const [filter, setFilter] = useState<Filter>("All");
  const [cursor, setCursor] = useState(new Date());
  const [events, setEvents] = useState<EventItem[]>([]);
  const [avdBookings, setAvdBookings] = useState<AvdBooking[]>([]);
  const [ppepSessions, setPpepSessions] = useState<PpepSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<SelectedItem>(null);

  useEffect(
    () => {
      if (permissionLoading || !person) return;
      return subscribePublicEvents(
        (items) => {
          setEvents(items);
          setLoading(false);
        },
        (message) => {
          setError(message);
          setLoading(false);
        },
      );
    },
    [permissionLoading, person],
  );
  useEffect(() => {
    if (permissionLoading || !person) return;
    if (!hasPortfolioAccess(person, "avd")) { setAvdBookings([]); return; }
    return subscribeAvdBookings((items) => { setAvdBookings(items); setLoading(false); }, setError);
  }, [permissionLoading, person]);
  useEffect(() => {
    if (permissionLoading || !person) return;
    if (!hasPortfolioAccess(person, "ppep")) { setPpepSessions([]); return; }
    return subscribePpepSessions((items) => { setPpepSessions(items); setLoading(false); }, setError);
  }, [permissionLoading, person]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursor)),
      end = endOfWeek(endOfMonth(cursor)),
      result: Date[] = [];
    for (let day = start; day <= end; day = addDays(day, 1)) result.push(day);
    return result;
  }, [cursor]);
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) =>
        addDays(startOfWeek(cursor), index),
      ),
    [cursor],
  );
  function move(direction: number) {
    setCursor((current) =>
      tab === "Month"
        ? direction > 0
          ? addMonths(current, 1)
          : subMonths(current, 1)
        : direction > 0
          ? addWeeks(current, 1)
          : subWeeks(current, 1),
    );
  }
  function eventsFor(date: Date) {
    return filter !== "AVD" && filter !== "PPEP"
      ? events.filter(
          (event) => event.date && isSameDay(eventDate(event), date),
        )
      : [];
  }
  function avdFor(date: Date) {
    return filter !== "Events" && filter !== "PPEP"
      ? avdBookings.filter((booking) => {
          const value = avdDate(booking);
          return value ? isSameDay(value, date) : false;
        })
      : [];
  }
  function ppepFor(date: Date) {
    return filter !== "Events" && filter !== "AVD"
      ? ppepSessions.filter((session) => isSameDay(ppepDate(session), date))
      : [];
  }
  const dayEvents = eventsFor(cursor),
    dayAvd = avdFor(cursor),
    dayPpep = ppepFor(cursor);

  return (
    <AppShell>
      <PageHeader
        title="Calendar"
        subtitle="Plan events and AVD requisitions across the institute schedule."
      />
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => move(-1)}
              className="btn-secondary !p-2"
              aria-label="Previous"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              onClick={() => setCursor(new Date())}
              className="btn-secondary"
            >
              Today
            </button>
            <button
              onClick={() => move(1)}
              className="btn-secondary !p-2"
              aria-label="Next"
            >
              <ChevronRight size={16} />
            </button>
            <span className="ml-2 font-bold">
              {tab === "Month"
                ? format(cursor, "MMMM yyyy")
                : tab === "Week"
                  ? `${format(weekDays[0], "MMM d")} – ${format(weekDays[6], "MMM d, yyyy")}`
                  : format(cursor, "EEEE, MMMM d, yyyy")}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 p-1">
              {(["All", "Events", "AVD", "PPEP"] as Filter[]).map((value) => (
                <button
                  onClick={() => setFilter(value)}
                  key={value}
                  className={`rounded-md px-3 py-2 text-xs font-semibold ${filter === value ? "bg-white text-primary shadow-sm" : "text-slate-500"}`}
                >
                  {value}
                </button>
              ))}
            </div>
            <div className="flex rounded-lg bg-slate-100 p-1">
              {["Month", "Week", "Day"].map((value) => (
                <button
                  onClick={() => setTab(value as "Month" | "Week" | "Day")}
                  key={value}
                  className={`rounded-md px-3 py-2 text-xs font-semibold ${tab === value ? "bg-white text-primary shadow-sm" : "text-slate-500"}`}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
        </div>
        {error ? (
          <p className="m-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
            {error}
          </p>
        ) : loading ? (
          <p className="py-16 text-center text-sm text-slate-400">
            Loading calendar...
          </p>
        ) : tab === "Month" ? (
          <div className="overflow-x-auto">
            <div className="min-w-[700px]">
              <div className="grid grid-cols-7 border-b">
                {days.map((day) => (
                  <div
                    key={day}
                    className="py-3 text-center text-xs font-semibold text-slate-500"
                  >
                    {day}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7">
                {monthDays.map((date) => (
                  <div
                    key={date.toISOString()}
                    className={`min-h-28 border-b border-r p-2 text-xs ${isSameMonth(date, cursor) ? "bg-white" : "bg-slate-50 text-slate-300"}`}
                  >
                    <span
                      className={`inline-grid h-6 w-6 place-items-center rounded-full ${isSameDay(date, new Date()) ? "bg-primary text-white" : "font-semibold"}`}
                    >
                      {format(date, "d")}
                    </span>
                    <div className="mt-1 space-y-1">
                      {eventsFor(date).map((event) => (
                        <EventPill
                          event={event}
                          onClick={() =>
                            setSelected({ kind: "event", item: event })
                          }
                          key={`event-${event.id}`}
                        />
                      ))}
                      {avdFor(date).map((booking) => (
                        <AvdPill
                          booking={booking}
                          onClick={() =>
                            setSelected({ kind: "avd", item: booking })
                          }
                          key={`avd-${booking.id}`}
                        />
                      ))}
                      {ppepFor(date).map((session) => (
                        <PpepPill
                          session={session}
                          onClick={() => setSelected({ kind: "ppep", item: session })}
                          key={`ppep-${session.id}`}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : tab === "Week" ? (
          <div className="overflow-x-auto">
            <div className="grid min-w-[760px] grid-cols-7">
              {weekDays.map((date) => (
                <div
                  className="min-h-[420px] border-r p-3"
                  key={date.toISOString()}
                >
                  <div
                    className={`mb-4 text-center text-xs font-semibold ${isSameDay(date, new Date()) ? "text-primary" : "text-slate-500"}`}
                  >
                    {format(date, "EEE")}
                    <strong className="mt-1 block text-lg">
                      {format(date, "d")}
                    </strong>
                  </div>
                  <div className="space-y-2">
                    {eventsFor(date).map((event) => (
                      <EventPill
                        event={event}
                        onClick={() =>
                          setSelected({ kind: "event", item: event })
                        }
                        key={`event-${event.id}`}
                      />
                    ))}
                    {avdFor(date).map((booking) => (
                      <AvdPill
                        booking={booking}
                        onClick={() =>
                          setSelected({ kind: "avd", item: booking })
                        }
                        key={`avd-${booking.id}`}
                      />
                    ))}
                    {ppepFor(date).map((session) => (
                      <PpepPill
                        session={session}
                        onClick={() => setSelected({ kind: "ppep", item: session })}
                        key={`ppep-${session.id}`}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-5">
            <h2 className="section-title mb-4">
              {format(cursor, "EEEE, MMMM d")}
            </h2>
            {dayEvents.length || dayAvd.length || dayPpep.length ? (
              <div className="space-y-3">
                {dayEvents.map((event) => (
                  <button
                    type="button"
                    onClick={() => setSelected({ kind: "event", item: event })}
                    className="block w-full rounded-xl border border-blue-100 bg-blue-50 p-4 text-left hover:bg-blue-100"
                    key={`event-${event.id}`}
                  >
                    <div className="font-bold text-blue-900">{event.title}</div>
                    <p className="mt-1 text-sm text-blue-700">
                      {event.time || "Time not specified"} ·{" "}
                      {event.location || "Location not specified"}
                    </p>
                  </button>
                ))}
                {dayAvd.map((booking) => (
                  <button
                    type="button"
                    onClick={() => setSelected({ kind: "avd", item: booking })}
                    className="block w-full rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-left hover:bg-emerald-100"
                    key={`avd-${booking.id}`}
                  >
                    <div className="font-bold text-emerald-900">
                      AVD Requisition
                    </div>
                    <p className="mt-1 text-sm text-emerald-700">
                      {booking.bookingOf || "Booking location not specified"} ·{" "}
                      {booking.classSection || "Class not specified"} ·{" "}
                      {booking.requestedBy || "Requester not specified"}
                    </p>
                  </button>
                ))}
                {dayPpep.map((session) => (
                  <button
                    type="button"
                    onClick={() => setSelected({ kind: "ppep", item: session })}
                    className="block w-full rounded-xl border border-violet-100 bg-violet-50 p-4 text-left hover:bg-violet-100"
                    key={`ppep-${session.id}`}
                  >
                    <div className="font-bold text-violet-900">{session.title}</div>
                    <p className="mt-1 text-sm text-violet-700">PPEP session · {session.participants.length} parent{session.participants.length === 1 ? "" : "s"}</p>
                  </button>
                ))}
              </div>
            ) : (
              <Empty text="No events, AVD requisitions, or PPEP sessions scheduled for this day." />
            )}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-5 border-t p-4 text-xs">
          <span>
            <i className="mr-2 inline-block h-3 w-3 rounded bg-blue-300" />
            Events
          </span>
          <span>
            <i className="mr-2 inline-block h-3 w-3 rounded bg-emerald-300" />
            AVD requisitions
          </span>
          <span>
            <i className="mr-2 inline-block h-3 w-3 rounded bg-violet-300" />
            PPEP sessions
          </span>
          <span className="text-slate-400">
            {events.length + avdBookings.length + ppepSessions.length} total item
            {events.length + avdBookings.length + ppepSessions.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>
      {selected && (
        <div
          className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p
                  className={`text-xs font-bold uppercase tracking-[0.18em] ${selected.kind === "event" ? "text-blue-600" : selected.kind === "ppep" ? "text-violet-600" : "text-emerald-600"}`}
                >
                  {selected.kind === "event" ? "Event details" : selected.kind === "ppep" ? "PPEP session details" : "AVD requisition details"}
                </p>
                <h2 className="mt-1 text-xl font-bold text-slate-950">
                  {selected.kind === "event" ? selected.item.title : selected.kind === "ppep" ? selected.item.title : "AVD Requisition"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
                aria-label="Close details"
              >
                <X size={18} />
              </button>
            </div>
            {selected.kind === "event" ? (
              <>
                <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                  <DetailRow label="Date" value={selected.item.date} />
                  <DetailRow label="Time" value={selected.item.time} />
                  <DetailRow label="Location" value={selected.item.location} />
                  <DetailRow label="Status" value={selected.item.status} />
                  <DetailRow
                    label="Expected People"
                    value={selected.item.expected}
                  />
                  <DetailRow
                    label="Created By"
                    value={eventCreatorLabel(selected.item)}
                  />
                </dl>
                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-400">Description</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                    {selected.item.description || "No description."}
                  </p>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <DetailRow
                    label="Portfolio / Class / Section / Teacher / Parents / Other"
                    value={selected.item.portfolioSections.join(", ")}
                  />
                  <DetailRow
                    label="Required Services / Facilities"
                    value={selected.item.services.join(", ")}
                  />
                </div>
              </>
            ) : selected.kind === "ppep" ? (
              <>
                <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                  <DetailRow label="Date" value={selected.item.date} />
                  <DetailRow label="Topic" value={selected.item.topic} />
                  <DetailRow label="Parents" value={selected.item.participants.length} />
                  <DetailRow label="Present" value={selected.item.participants.filter((participant) => participant.attendance === "Present").length} />
                </dl>
                {selected.item.notes && <div className="mt-4 rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-400">Notes</p><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{selected.item.notes}</p></div>}
              </>
            ) : (
              <>
                <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                  <DetailRow
                    label="Date of Execution"
                    value={selected.item.dateOfExecution}
                  />
                  <DetailRow label="Status" value={avdStatus(selected.item)} />
                  <DetailRow
                    label="Booking Of"
                    value={selected.item.bookingOf}
                  />
                  <DetailRow
                    label="Class / Section"
                    value={selected.item.classSection}
                  />
                  <DetailRow
                    label="Requested By"
                    value={selected.item.requestedBy}
                  />
                  <DetailRow
                    label="AVD Service Provider"
                    value={selected.item.serviceProvider}
                  />
                  <DetailRow
                    label="Resources / Task"
                    value={selected.item.requiredServices.join(", ")}
                  />
                </dl>
                <div className="mt-4 rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-400">
                    Other Details to Brief the Event if Needed
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                    {selected.item.otherDetails || "No additional details."}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
