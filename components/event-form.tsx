"use client";
import { KeyboardEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { EventItem, PersonDirectoryEntry } from "@/lib/data";
import { subscribePeopleDirectory } from "@/lib/realtime-data";
import { saveEvent } from "@/lib/firebase-events";
import { auth } from "@/lib/firebase";
import { canEditEvent } from "@/lib/event-permissions";
import { useCurrentPerson } from "@/lib/use-current-person";
import { PeopleModal, PersonRow } from "./person-list";
import { X } from "lucide-react";

const suggestions = [
  "Sound System",
  "Mic Service",
  "Projector",
  "Chairs",
  "Tables",
  "Carpet",
  "Water",
  "Refreshments",
  "Photography",
  "Parking",
  "Transport",
  "First Aid",
];
export function EventForm({ event }: { event?: EventItem }) {
  const router = useRouter();
  const { person } = useCurrentPerson();
  const [selected, setSelected] = useState(event?.people || []),
    [services, setServices] = useState(event?.services || []),
    [tag, setTag] = useState(""),
    [portfolioSections, setPortfolioSections] = useState(
      event?.portfolioSections || [],
    ),
    [portfolioTag, setPortfolioTag] = useState(""),
    [creatorName, setCreatorName] = useState(
      event?.createdByName || auth?.currentUser?.displayName || "",
    ),
    [creatorPosition, setCreatorPosition] = useState(
      event?.createdByPosition || "",
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [people, setPeople] = useState<PersonDirectoryEntry[]>([]);
  useEffect(
    () =>
      subscribePeopleDirectory(setPeople),
    [],
  );
  useEffect(() => {
    if (person) {
      setCreatorName((current) => current || person.name);
      setCreatorPosition((current) => current || person.position);
    }
  }, [person]);
  function addTag(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && tag.trim()) {
      e.preventDefault();
      if (!services.includes(tag.trim()))
        setServices([...services, tag.trim()]);
      setTag("");
    }
  }
  function addPortfolioTag(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && portfolioTag.trim()) {
      e.preventDefault();
      if (!portfolioSections.includes(portfolioTag.trim()))
        setPortfolioSections([...portfolioSections, portfolioTag.trim()]);
      setPortfolioTag("");
    }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    if (event && !canEditEvent(person, event)) {
      setError("Event access is required to edit this event.");
      return;
    }
    const f = new FormData(e.currentTarget);
    try {
      setBusy(true);
      await saveEvent(
        {
          title: String(f.get("title")),
          date: String(f.get("date")),
          start: String(f.get("start")),
          end: String(f.get("end")),
          location: String(f.get("location")),
          expected: Number(f.get("expected") || 0),
          description: String(f.get("description") || ""),
          people: selected,
          services,
          portfolioSections,
          creatorName,
          creatorPosition,
          album: String(f.get("album") || ""),
        },
        event?.id || undefined,
      );
      router.push("/events");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save event.");
    } finally {
      setBusy(false);
    }
  }
  const fields = [
    ["Event Title *", "title", "text", event?.title || ""],
    ["Date *", "date", "date", event?.date || ""],
    ["Start Time *", "start", "time", event?.start || ""],
    ["End Time *", "end", "time", event?.end || ""],
    ["Location *", "location", "text", event?.location || ""],
    [
      "Expected People",
      "expected",
      "number",
      event?.expected ? String(event.expected) : "",
    ],
  ];
  return (
    <form onSubmit={submit} className="event-form space-y-5">
      <section className="event-basic card p-5">
        <h2 className="section-title">Basic Information</h2>
        <p className="event-basic-summary mb-5 mt-1 text-xs text-slate-500">
          Add the key details people need to know.
        </p>
        <div className="event-basic-grid grid grid-cols-2 gap-4">
          {fields.map(([label, name, type, value]) => (
            <label
              key={name}
              className={name === "title" || name === "date" ? "col-span-2 sm:col-span-1" : undefined}
            >
              <span className="label">{label}</span>
              <input
                name={name}
                type={type}
                required={label.includes("*")}
                min={type === "number" ? "0" : undefined}
                className="input"
                defaultValue={value}
              />
            </label>
          ))}
          <label className="col-span-2">
            <span className="label">Description</span>
            <textarea
              name="description"
              className="input min-h-24"
              defaultValue={event?.description || ""}
            />
          </label>
          {event && (
            <label className="col-span-2">
              <span className="label">Photo album link</span>
              <input
                name="album"
                type="url"
                className="input"
                defaultValue={event.album || ""}
              />
            </label>
          )}
        </div>
      </section>
      <section className="card p-5">
        <h2 className="section-title">
          Portfolio / Class / Section / Teacher / Parents / Other
        </h2>
        <p className="mb-4 mt-1 text-xs text-slate-500">
          Type a portfolio, class, or section and press Enter.
        </p>
        <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2">
          {portfolioSections.map((item) => (
            <span className="chip" key={item}>
              {item}
              <button
                type="button"
                aria-label={`Remove ${item}`}
                onClick={() =>
                  setPortfolioSections(
                    portfolioSections.filter((x) => x !== item),
                  )
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
          <input
            value={portfolioTag}
            onChange={(e) => setPortfolioTag(e.target.value)}
            onKeyDown={addPortfolioTag}
            className="min-w-36 flex-1 border-0 px-2 py-1 text-sm outline-none"
            placeholder="Add portfolio, class, or section..."
          />
        </div>
      </section>
      <section className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="section-title">People Required for this Event</h2>
            <p className="mt-1 text-xs text-slate-500">
              Select institute members who are required for this event.
            </p>
          </div>
          <PeopleModal selected={selected} onAdd={setSelected} />
        </div>
        <div className="mt-4">
          {selected.length === 0 ? (
            <p className="py-5 text-center text-sm text-slate-400">
              No people selected.
            </p>
          ) : (
            selected.map((id) => {
              const p = people.find((x) => x.id === id);
              return p ? (
                <PersonRow
                  key={id}
                  person={p}
                  onRemove={() => setSelected(selected.filter((x) => x !== id))}
                />
              ) : null;
            })
          )}
        </div>
      </section>
      <section className="card p-5">
        <h2 className="section-title">Required Services / Facilities</h2>
        <p className="mb-4 mt-1 text-xs text-slate-500">
          Type a service and press Enter.
        </p>
        <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2">
          {services.map((s) => (
            <span className="chip" key={s}>
              {s}
              <button
                type="button"
                onClick={() => setServices(services.filter((x) => x !== s))}
              >
                <X size={12} />
              </button>
            </span>
          ))}
          <input
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            onKeyDown={addTag}
            className="min-w-36 flex-1 border-0 px-2 py-1 text-sm outline-none"
            placeholder="Add a service..."
          />
        </div>
        <div className="event-suggestions scrollbar-none mt-3 flex flex-wrap gap-2">
          {suggestions
            .filter((x) => !services.includes(x))
            .map((x) => (
              <button
                type="button"
                onClick={() => setServices([...services, x])}
                key={x}
                className="shrink-0 whitespace-nowrap text-xs text-primary hover:underline"
              >
                + {x}
              </button>
            ))}
        </div>
      </section>
      {error && (
        <p className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={() => router.back()}
          className="btn-secondary"
        >
          Cancel
        </button>
        <button disabled={busy} className="btn-primary disabled:opacity-60">
          {busy ? "Saving..." : event ? "Save Changes" : "Create Event"}
        </button>
      </div>
    </form>
  );
}
