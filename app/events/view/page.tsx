"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { onAuthStateChanged } from "firebase/auth";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Share2, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { Badge, Empty, PageHeader, statusTone } from "@/components/ui";
import { eventCreatorLabel, EventItem, Person } from "@/lib/data";
import { auth } from "@/lib/firebase";
import { canEditEvent, canFollowUpEvent } from "@/lib/event-permissions";
import {
  deleteEventWithReason,
  subscribeEvents,
  subscribeCurrentPerson,
} from "@/lib/realtime-data";
export default function EventView() {
  const router = useRouter(),
    [event, setEvent] = useState<EventItem | null>(null),
    [person, setPerson] = useState<Person | null>(null),
    [loading, setLoading] = useState(true),
    [showDelete, setShowDelete] = useState(false),
    [reason, setReason] = useState(""),
    [error, setError] = useState(""),
    [deleting, setDeleting] = useState(false),
    [shareMessage, setShareMessage] = useState("");
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id"),
      stopEvents = subscribeEvents((items) => {
        setEvent(items.find((e) => e.id === id) || null);
        setLoading(false);
      });
    let stopPeople = () => {};
    const stopAuth = auth
      ? onAuthStateChanged(auth, (user) => {
          stopPeople();
          if (user)
            stopPeople = subscribeCurrentPerson(user.uid, setPerson);
          else setPerson(null);
        })
      : () => {};
    return () => {
      stopEvents();
      stopPeople();
      stopAuth();
    };
  }, []);
  async function remove() {
    if (!event || !person?.lead) return;
    try {
      setDeleting(true);
      setError("");
      await deleteEventWithReason(event, reason, person.email || person.name);
      router.push("/events");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete event.");
      setDeleting(false);
    }
  }
  async function shareEvent() {
    if (!event) return;
    const text = [
      `Event Announcement: ${event.title}`,
      `Date: ${event.date}`,
      `Time: ${event.time}`,
      `Location: ${event.location}`,
      `Created by: ${eventCreatorLabel(event)}`,
      event.expected ? `Expected people: ${event.expected}` : "",
      "",
      event.description || "Please save the date and ensure your attendance.",
      event.portfolioSections.length ? `\nFor: ${event.portfolioSections.join(", ")}` : "",
      event.services.length ? `Required facilities: ${event.services.join(", ")}` : "",
    ].filter(Boolean).join("\n");
    setShareMessage("");
    if (navigator.share) {
      try {
        await navigator.share({ title: event.title, text, url: window.location.href });
        setShareMessage("Event announcement ready to share.");
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    setShareMessage("WhatsApp opened. Choose the group where you want to share this event.");
  }
  async function shareEventImage() {
    if (!event) return;
    const announcementText = [
      `Event Announcement: ${event.title}`,
      `Date: ${event.date}`,
      `Time: ${event.time}`,
      `Location: ${event.location}`,
      `Created by: ${eventCreatorLabel(event)}`,
      event.expected ? `Expected people: ${event.expected}` : "",
      "",
      event.description || "Please save the date and ensure your attendance.",
      event.portfolioSections.length ? `\nFor: ${event.portfolioSections.join(", ")}` : "",
      event.services.length ? `Required facilities: ${event.services.join(", ")}` : "",
      "",
      `Event page: ${window.location.href}`,
    ].filter(Boolean).join("\n");
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 900;
    const context = canvas.getContext("2d");
    if (!context) return;
    const logo = await new Promise<HTMLImageElement | null>((resolve) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = "/alhaq-logo.png";
    });
    const drawWrapped = (text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number) => {
      const words = text.split(/\s+/).filter(Boolean);
      let line = "";
      let lines = 0;
      for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (context.measureText(next).width > maxWidth && line) {
          context.fillText(line, x, y + lines * lineHeight);
          lines += 1;
          line = word;
          if (lines === maxLines - 1) break;
        } else line = next;
      }
      if (lines < maxLines && line) context.fillText(line, x, y + lines * lineHeight);
      return lines + 1;
    };
    const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, "#b91c1c");
    gradient.addColorStop(1, "#15803d");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "rgba(255,255,255,0.12)";
    context.beginPath();
    context.arc(1420, 80, 260, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#ffffff";
    context.roundRect(90, 82, 1420, 736, 30);
    context.fill();
    if (logo) context.drawImage(logo, 1370, 112, 92, 92);
    context.fillStyle = "#2563eb";
    context.font = "700 25px Arial";
    context.fillText("AL-HAQ REC  •  EVENT ANNOUNCEMENT", 150, 155);
    context.fillStyle = "#0f172a";
    context.font = "700 58px Arial";
    drawWrapped(event.title, 150, 245, 1250, 72, 2);
    context.fillStyle = "#475569";
    context.font = "400 28px Arial";
    context.fillText(`${event.date || "Date to be announced"}   •   ${event.time || "Time to be announced"}`, 150, 390);
    context.fillText(`Location: ${event.location || "To be announced"}`, 150, 440);
    context.fillStyle = "#64748b";
    context.font = "400 22px Arial";
    drawWrapped(`Created by: ${eventCreatorLabel(event)}`, 150, 480, 1250, 28, 1);
    context.fillStyle = "#1d4ed8";
    context.font = "700 25px Arial";
    context.fillText("DETAILS", 150, 520);
    context.fillStyle = "#334155";
    context.font = "400 25px Arial";
    drawWrapped(event.description || "Please save the date and ensure your attendance.", 150, 565, 1250, 36, 3);
    context.fillStyle = "#1d4ed8";
    context.font = "700 21px Arial";
    context.fillText("PORTFOLIO / CLASS / SECTION / TEACHER / PARENTS / OTHER", 150, 700);
    context.fillStyle = "#334155";
    context.font = "400 22px Arial";
    drawWrapped(event.portfolioSections.length ? event.portfolioSections.join("  •  ") : "Not specified", 150, 735, 1250, 30, 1);
    context.fillStyle = "#1d4ed8";
    context.font = "700 21px Arial";
    context.fillText("REQUIRED SERVICES / FACILITIES", 150, 775);
    context.fillStyle = "#334155";
    context.font = "400 22px Arial";
    drawWrapped(event.services.length ? event.services.join("  •  ") : "Not specified", 150, 810, 1250, 30, 1);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) return;
    const fileName = `${event.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "event"}-announcement.png`;
    const file = new File([blob], fileName, { type: "image/png" });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ title: event.title, text: announcementText, files: [file] });
        setShareMessage("Event image and message shared successfully.");
        return;
      } catch (shareError) {
        if (shareError instanceof DOMException && shareError.name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setShareMessage("Image download started. Opening WhatsApp with the event message...");
    window.setTimeout(() => {
      window.open(`https://wa.me/?text=${encodeURIComponent(announcementText)}`, "_blank", "noopener,noreferrer");
      setShareMessage("Image downloaded first. WhatsApp opened with the event message ready to send.");
    }, 800);
  }
  if (loading)
    return (
      <AppShell>
        <p className="text-sm text-slate-400">Loading event...</p>
      </AppShell>
    );
  if (!event)
    return (
      <AppShell>
        <div className="card p-6">
          <Empty text="Event not found." />
          <Link href="/events" className="btn-secondary">
            Back to Events
          </Link>
        </div>
      </AppShell>
    );
  const mayEdit = canEditEvent(person, event),
    mayFollowUp = canFollowUpEvent(person, event);
  return (
    <AppShell>
      <PageHeader
        title={event.title}
        subtitle="Event information and assignments"
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/events" className="btn-secondary">
              Back
            </Link>
            <button type="button" onClick={() => void shareEventImage()} className="btn-primary">
              <Share2 size={15} />
              Share Event
            </button>
            {mayEdit && <Link
              href={`/events/edit?id=${encodeURIComponent(event.id)}`}
              className="btn-primary"
            >
              Edit Event
            </Link>}
            {mayFollowUp && (
              <Link
                href={`/events/follow-up?id=${encodeURIComponent(event.id)}`}
                className="btn border border-emerald-200 bg-emerald-50 text-emerald-700"
              >
                <ClipboardCheck size={15} />
                Follow-Up
              </Link>
            )}
            {mayEdit && person?.lead && (
              <button
                onClick={() => setShowDelete(true)}
                className="btn border border-rose-200 bg-rose-50 text-rose-700"
              >
                <Trash2 size={15} />
                Delete
              </button>
            )}
          </div>
        }
      />
      {shareMessage && <p className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{shareMessage}</p>}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-4 flex justify-between">
            <h2 className="section-title">Event Information</h2>
            <Badge tone={statusTone(event.status)}>{event.status}</Badge>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              ["Date", event.date],
              ["Time", event.time],
              ["Location", event.location],
              ["Expected People", String(event.expected)],
              ["Created By", eventCreatorLabel(event)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 p-3">
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="mt-1 text-sm font-semibold">{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="card p-5">
          <h2 className="section-title">Description</h2>
          <p className="mt-3 text-sm text-slate-600">
            {event.description || "No description."}
          </p>
          <h2 className="section-title mt-6">Portfolio / Class / Section / Teacher / Parents / Other</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {event.portfolioSections.length ? (
              event.portfolioSections.map((item) => (
                <span className="chip" key={item}>
                  {item}
                </span>
              ))
            ) : (
              <span className="text-sm text-slate-400">None assigned.</span>
            )}
          </div>
          <h2 className="section-title mt-6">Required Services / Facilities</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {event.services.length ? (
              event.services.map((s) => (
                <span className="chip" key={s}>
                  {s}
                </span>
              ))
            ) : (
              <span className="text-sm text-slate-400">None assigned.</span>
            )}
          </div>
        </section>
      </div>
      {showDelete && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex justify-between">
              <div>
                <h2 className="text-lg font-bold">Delete event</h2>
                <p className="mt-1 text-sm text-slate-500">
                  This removes the event from active calendars.
                </p>
              </div>
              <button onClick={() => setShowDelete(false)}>
                <X size={20} />
              </button>
            </div>
            <label className="mt-5 block">
              <span className="label">Reason for deletion *</span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="input min-h-24"
              />
            </label>
            {error && (
              <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setShowDelete(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={remove}
                disabled={!reason.trim() || deleting}
                className="btn bg-rose-600 text-white disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete Event"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
