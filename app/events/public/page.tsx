"use client";

import { useEffect, useState } from "react";
import { CalendarDays, Clock, MapPin, UserRound } from "lucide-react";
import { AccountShell } from "@/components/account-shell";
import { Badge, Empty, PageHeader, statusTone } from "@/components/ui";
import { eventCreatorLabel, EventItem } from "@/lib/data";
import { pakistanToday } from "@/lib/pakistan-time";
import { subscribePublicEvents } from "@/lib/realtime-data";

export default function EventsForAccounts() {
  const [tab, setTab] = useState("Upcoming");
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(
    () =>
      subscribePublicEvents(
        (items) => {
          setEvents(items);
          setLoading(false);
        },
        (message) => {
          setError(message);
          setLoading(false);
        },
      ),
    [],
  );

  const filtered = events.filter((event) =>
    tab === "Today"
      ? event.date === pakistanToday()
      : tab === "Recent"
        ? event.status === "Completed"
        : event.status === "Upcoming",
  );

  return (
    <AccountShell>
      <PageHeader
        title="REC Events"
        subtitle="Upcoming and recent events for REC account holders."
      />
      <main className="mx-auto max-w-6xl">
        <div className="mx-auto my-6 flex w-fit rounded-xl border bg-white p-1">
          {["Today", "Upcoming", "Recent"].map((item) => (
            <button
              key={item}
              onClick={() => setTab(item)}
              className={`rounded-lg px-5 py-2 text-sm font-semibold ${tab === item ? "bg-primary text-white" : "text-slate-500"}`}
            >
              {item}
            </button>
          ))}
        </div>
        {error ? (
          <p className="rounded-lg bg-rose-50 p-4 text-center text-sm text-rose-700">
            {error}
          </p>
        ) : loading ? (
          <p className="py-12 text-center text-sm text-slate-400">
            Loading events...
          </p>
        ) : filtered.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((event) => (
              <article className="card p-5" key={event.id}>
                <div className="mb-4 flex justify-between">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-primary">
                    <CalendarDays />
                  </div>
                  <Badge tone={statusTone(event.status)}>{event.status}</Badge>
                </div>
                <h2 className="text-lg font-bold">{event.title}</h2>
                {eventCreatorLabel(event) && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                    <UserRound size={13} /> {eventCreatorLabel(event)}
                  </p>
                )}
                <div className="mt-4 space-y-2 text-sm text-slate-500">
                  <p className="flex gap-2">
                    <CalendarDays size={16} /> {event.date}
                  </p>
                  <p className="flex gap-2">
                    <Clock size={16} /> {event.time || "Time not specified"}
                  </p>
                  <p className="flex gap-2">
                    <MapPin size={16} /> {event.location || "Location not specified"}
                  </p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Empty text={`No ${tab.toLowerCase()} events found.`} />
        )}
      </main>
    </AccountShell>
  );
}
