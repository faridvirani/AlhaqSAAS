"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Clock3, Plus, Save, Search, Users, X, XCircle } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppShell } from "@/components/sidebar";
import { Empty, PageHeader } from "@/components/ui";
import { PpepParticipant, PpepParent, PpepSession } from "@/lib/data";
import {
  savePpepSession,
  subscribePpepParents,
  subscribePpepSessions,
} from "@/lib/realtime-data";
import {
  hasPortfolioWriteAccess,
  useCurrentPerson,
} from "@/lib/use-current-person";

const sectionOptions = ["IBT-KG-II (ECD section)", "1-3 (LPS section)", "4-7 (UPS section)", "8-HRE-I (Step Section)", "HRE-II (HRE)"];
const parentSection = (value = "") => {
  const normalized = value.trim().toUpperCase().replace(/\s+/g, " ");
  if (["IBTEDA", "NURSERY", "KG I", "KG-I", "KG-1", "KG 1", "KG II", "KG-II", "KG-2", "KG 2", "IBT", "ECD"].some((name) => normalized.includes(name))) return "IBT-KG-II (ECD section)";
  const match = normalized.match(/(?:CLASS\s*)?(\d+)/);
  const classNumber = match ? Number(match[1]) : null;
  if (classNumber !== null && classNumber <= 3) return "1-3 (LPS section)";
  if (classNumber !== null && classNumber <= 7) return "4-7 (UPS section)";
  if (classNumber !== null && classNumber >= 8) return "8-HRE-I (Step Section)";
  if (normalized.includes("HRE II") || normalized.includes("HRE-II")) return "HRE-II (HRE)";
  if (normalized.includes("HRE I") || normalized.includes("HRE-I")) return "8-HRE-I (Step Section)";
  return "Other / unassigned";
};
const parentBelongsToSection = (parent: PpepParent, section: string) =>
  parent.className
    .split(/\s*\|\s*/)
    .filter(Boolean)
    .some((className) => parentSection(className) === section);

const compactChildLabel = (value: string) => {
  const seen = new Set<string>();
  return value.split(/\s+·\s+/).map((part) => part.trim()).filter(Boolean).filter((part) => {
    const key = part.replace(/^Class:\s*/i, "").trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join(" · ");
};
const participantClassNames = (participant: PpepParticipant) => String(participant.className || "").split(/\s*\|\s*/).map((item) => item.trim()).filter(Boolean);
const participantStudentSections = (participant: PpepParticipant) => {
  const ids = participant.studentIds || [];
  const classes = participantClassNames(participant);
  const children = String(participant.childName || "").split(/\s*\|\s*/).map((item) => item.trim()).filter(Boolean);
  const count = Math.max(ids.length, classes.length, children.length, 1);
  return Array.from({ length: count }, (_, index) => ({
    key: ids[index] || `${participant.id}-${index}`,
    section: parentSection(classes[index] || classes[0] || ""),
  }));
};
const initials = (value = "") => value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "P";

export function PpepSessionAttendance() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("sessionId") || "";
  const { person, loading: personLoading } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "ppep");
  const [sessions, setSessions] = useState<PpepSession[]>([]);
  const [parents, setParents] = useState<PpepParent[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState("");
  const [title, setTitle] = useState("");
  const [speakerName, setSpeakerName] = useState("");
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [overallFeedback, setOverallFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [addParentOpen, setAddParentOpen] = useState(false);
  const [parentQuery, setParentQuery] = useState("");
  const [attendanceQuery, setAttendanceQuery] = useState("");
  const [attendanceStatus, setAttendanceStatus] = useState<"all" | PpepParticipant["attendance"]>("all");
  const [attendanceSection, setAttendanceSection] = useState("");
  const [parentSectionFilter, setParentSectionFilter] = useState("");
  const [newParentName, setNewParentName] = useState("");
  const [newParentChild, setNewParentChild] = useState("");
  const [newParentClass, setNewParentClass] = useState("");

  useEffect(() => subscribePpepSessions(setSessions, setError), []);
  useEffect(() => subscribePpepParents(setParents, setError), []);
  const session = useMemo(() => {
    const found = sessions.find((item) => item.id === sessionId);
    if (!found) return null;
    return {
      ...found,
      participants: found.participants.map((participant) => {
        const parent = parents.find((item) => item.id === participant.parentId || item.fullName === participant.name);
        const childName = participant.childName || parent?.childName || "";
        const className = participant.className || parent?.className || "";
        return {
          ...participant,
          childName: compactChildLabel(childName),
          className,
          studentIds: participant.studentIds || parent?.studentIds || [],
        };
      }),
    };
  }, [sessions, parents, sessionId]);
  const sectionParticipants = useMemo(() => (session?.participants || []).filter((participant) =>
    !attendanceSection || participantClassNames(participant).some((className) => parentSection(className) === attendanceSection),
  ), [attendanceSection, session]);
  const selectedSessionSections = useMemo(() => {
    if (session?.selectedSections?.length) return session.selectedSections;
    const inferred = sectionOptions.filter((section) => Boolean(session?.participants?.length) && (session?.participants || []).every((participant) =>
      participantStudentSections(participant).some((student) => student.section === section),
    ));
    return inferred;
  }, [session]);
  const filteredParticipants = useMemo(() => {
    const query = attendanceQuery.trim().toLowerCase();
    if (!query && attendanceStatus === "all") return sectionParticipants;
    return sectionParticipants.filter((participant) =>
      (attendanceStatus === "all" || participant.attendance === attendanceStatus) &&
      [participant.name, participant.childName, participant.className]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
  }, [attendanceQuery, attendanceStatus, sectionParticipants]);
  const parentPresent = sectionParticipants.filter((participant) => participant.attendance === "Present").length;
  const parentAbsent = sectionParticipants.filter((participant) => participant.attendance === "Absent").length;
  const parentPending = sectionParticipants.filter((participant) => participant.attendance === "Not marked").length;
  const sessionStudentCount = useMemo(() => {
    const keys = new Set<string>();
    (session?.participants || []).forEach((participant) => participantStudentSections(participant)
      .filter((student) => !attendanceSection || student.section === attendanceSection)
      .forEach((student) => keys.add(student.key)));
    return keys.size;
  }, [attendanceSection, selectedSessionSections, session]);
  const sessionStudentPresentCount = useMemo(() => {
    const keys = new Set<string>();
    (session?.participants || []).filter((participant) => participant.attendance === "Present")
      .forEach((participant) => participantStudentSections(participant)
        .filter((student) => !attendanceSection || student.section === attendanceSection)
        .forEach((student) => keys.add(student.key)));
    return keys.size;
  }, [attendanceSection, selectedSessionSections, session]);
  const markedParents = parentPresent + parentAbsent;
  const markedPercent = session?.participants.length ? Math.round((markedParents / session.participants.length) * 100) : 0;

  function startEdit() {
    if (!session) return;
    setDate(session.date);
    setTitle(session.title);
    setSpeakerName(session.speakerName || "");
    setTopic(session.topic);
    setNotes(session.notes);
    setOverallFeedback(session.overallFeedback || "");
    setEditing(true);
  }
  async function saveDetails(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session || !canWrite || !title.trim()) return;
    try {
      setBusy(true);
      setError("");
      await savePpepSession(
        {
          date,
          title: title.trim(),
          speakerName: speakerName.trim(),
          audioVideoLink: session.audioVideoLink || "",
          picturesLink: session.picturesLink || "",
          topic: topic.trim(),
          notes: notes.trim(),
          overallFeedback: overallFeedback.trim(),
          participants: session.participants,
          selectedSections: session.selectedSections || [],
        },
        session.id,
      );
      setEditing(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update session.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function updateAttendance(
    participantId: string,
    attendance: PpepParticipant["attendance"],
  ) {
    if (!session || !canWrite) return;
    const participants = session.participants.map((participant) =>
      participant.id === participantId
        ? { ...participant, attendance }
        : participant,
    );
    try {
      await savePpepSession(
        {
          date: session.date,
          title: session.title,
          speakerName: session.speakerName || "",
          audioVideoLink: session.audioVideoLink || "",
          picturesLink: session.picturesLink || "",
          topic: session.topic,
          notes: session.notes,
          overallFeedback: session.overallFeedback || "",
          participants,
          selectedSections: session.selectedSections || [],
        },
        session.id,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update attendance.",
      );
    }
  }
  async function addParent(parent: PpepParent) {
    if (
      !session ||
      !canWrite ||
      session.participants.some(
        (participant) => participant.parentId === parent.id,
      )
    )
      return;
    try {
      setError("");
      await savePpepSession(
        {
          date: session.date,
          title: session.title,
          speakerName: session.speakerName || "",
          audioVideoLink: session.audioVideoLink || "",
          picturesLink: session.picturesLink || "",
          topic: session.topic,
          notes: session.notes,
          overallFeedback: session.overallFeedback || "",
          participants: [
            ...session.participants,
            {
              id: `parent-${parent.id}`,
              parentId: parent.id,
              name: parent.fullName || "Unnamed parent",
              contact: parent.primaryMobile || parent.email || "",
              childName: parent.childName,
              className: parent.className,
              attendance: "Not marked",
            },
          ],
          selectedSections: session.selectedSections || [],
        },
        session.id,
      );
      setAddParentOpen(false);
      setParentQuery("");
      setParentSectionFilter("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add parent.");
    }
  }
  async function addNewParent() {
    if (!session || !canWrite || !newParentName.trim()) return;
    try {
      setError("");
      await savePpepSession(
        {
          date: session.date,
          title: session.title,
          speakerName: session.speakerName || "",
          audioVideoLink: session.audioVideoLink || "",
          picturesLink: session.picturesLink || "",
          topic: session.topic,
          notes: session.notes,
          overallFeedback: session.overallFeedback || "",
          participants: [
            ...session.participants,
            {
              id: `oneoff-${Date.now()}`,
              name: newParentName.trim(),
              contact: "",
              childName: [newParentChild.trim(), newParentClass.trim()]
                .filter(Boolean)
                .join(" · "),
              className: newParentClass.trim(),
              attendance: "Not marked",
              sessionOnly: true,
            },
          ],
          selectedSections: session.selectedSections || [],
        },
        session.id,
      );
      setNewParentName("");
      setNewParentChild("");
      setNewParentClass("");
      setAddParentOpen(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to add new parent.",
      );
    }
  }
  return (
    <AppShell>
      <PageHeader
        title="Parent Attendance"
        subtitle="Mark parent and student attendance for this session."
        action={
          <button
            type="button"
            onClick={() => router.push("/portfolio/ppep")}
            className="btn-secondary"
          >
            <ArrowLeft size={15} /> Back to sessions
          </button>
        }
      />
      {personLoading ? (
        <p className="text-sm text-slate-500">Checking PPEP access...</p>
      ) : !person ? (
        <section className="card p-6">
          <Empty text="Your account could not be loaded." />
        </section>
      ) : !session ? (
        <section className="card p-6">
          <Empty text="Session not found." />
        </section>
      ) : (
        <section className="space-y-5">
          <div className="rounded-2xl bg-gradient-to-br from-blue-700 via-blue-600 to-indigo-700 p-6 text-white shadow-lg shadow-blue-900/10">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-100">PPEP attendance session</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">{session.title}</h2>
            <p className="mt-2 text-sm text-blue-100">
              {session.date}
              {session.topic ? ` · Topic: ${session.topic}` : ""}
              {session.speakerName ? ` · Speaker: ${session.speakerName}` : ""}
            </p>
            {(session.audioVideoLink || session.picturesLink) && <div className="mt-4 flex flex-wrap gap-2">
              <a href={session.audioVideoLink || session.picturesLink} target="_blank" rel="noreferrer" className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/25">Photos &amp; Videos folder</a>
            </div>}
            {session.notes && <p className="mt-3 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-white/85">{session.notes}</p>}
            {session.overallFeedback && <p className="mt-3 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-white/90"><span className="font-semibold">Overall feedback: </span>{session.overallFeedback}</p>}
          </div>
          <div className="card p-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="flex items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/80 p-4"><span className="grid h-10 w-10 place-items-center rounded-full bg-blue-100 text-blue-600"><Users size={20} /></span><div><p className="text-2xl font-bold text-blue-700">{sectionParticipants.length}</p><p className="text-xs font-semibold text-slate-600">Parents</p></div></div>
            <div className="flex items-center gap-3 rounded-xl border border-emerald-100 bg-emerald-50/80 p-4"><span className="grid h-10 w-10 place-items-center rounded-full bg-emerald-100 text-emerald-600"><Check size={20} /></span><div><p className="text-2xl font-bold text-emerald-700">{parentPresent}</p><p className="text-xs font-semibold text-slate-600">Present</p></div></div>
            <div className="flex items-center gap-3 rounded-xl border border-rose-100 bg-rose-50/80 p-4"><span className="grid h-10 w-10 place-items-center rounded-full bg-rose-100 text-rose-600"><XCircle size={20} /></span><div><p className="text-2xl font-bold text-rose-700">{parentAbsent}</p><p className="text-xs font-semibold text-slate-600">Absent</p></div></div>
            <div className="flex items-center gap-3 rounded-xl border border-amber-100 bg-amber-50/80 p-4"><span className="grid h-10 w-10 place-items-center rounded-full bg-amber-100 text-amber-600"><Clock3 size={20} /></span><div><p className="text-2xl font-bold text-amber-700">{parentPending}</p><p className="text-xs font-semibold text-slate-600">Pending</p></div></div>
            <div className="flex items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50/80 p-4"><span className="grid h-10 w-10 place-items-center rounded-full bg-indigo-100 text-indigo-600"><Users size={20} /></span><div><p className="text-xl font-bold text-indigo-700">{sessionStudentCount} / {sessionStudentPresentCount}</p><p className="text-xs font-semibold text-slate-600">Students total / present</p></div></div>
          </div>
          <div className="hidden mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[["Total parents", session.participants.length, "bg-blue-50 text-blue-700"], ["Present", session.participants.filter((participant) => participant.attendance === "Present").length, "bg-emerald-50 text-emerald-700"], ["Absent", session.participants.filter((participant) => participant.attendance === "Absent").length, "bg-rose-50 text-rose-700"], ["Pending", session.participants.filter((participant) => participant.attendance === "Not marked").length, "bg-amber-50 text-amber-700"]].map(([label, value, color]) => <div key={String(label)} className={`rounded-xl p-3 ${color}`}><p className="text-xl font-bold">{value}</p><p className="mt-1 text-[10px] font-bold uppercase tracking-wide">{label}</p></div>)}
          </div>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-slate-900">Parent attendance</h3>
              <span className="text-xs text-slate-500">
                {sectionParticipants.length} parent
                {sectionParticipants.length === 1 ? "" : "s"}
              </span>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => setAddParentOpen(true)}
                className="btn-primary"
              >
                <Plus size={15} /> Add parent
              </button>
            )}
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_160px_220px]">
            <label className="relative block">
              <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={attendanceQuery}
                onChange={(event) => setAttendanceQuery(event.target.value)}
                className="input pl-9"
                placeholder="Search parent, child, or class..."
                aria-label="Search parent attendance"
              />
            </label>
            <select value={attendanceStatus} onChange={(event) => setAttendanceStatus(event.target.value as typeof attendanceStatus)} className="input" aria-label="Filter attendance status">
              <option value="all">All status</option>
              <option value="Present">Present</option>
              <option value="Absent">Absent</option>
              <option value="Not marked">Not marked</option>
            </select>
            <select value={attendanceSection} onChange={(event) => setAttendanceSection(event.target.value)} className="input" aria-label="Filter attendance section">
              <option value="">All sections</option>
              {sectionOptions.map((section) => <option key={section} value={section}>{section}</option>)}
            </select>
          </div>
          <div className="mt-3 space-y-2">
            {filteredParticipants.map((participant) => (
              <div
                key={participant.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-sm transition hover:border-blue-100 hover:shadow-md"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">{initials(participant.name)}</span>
                  <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {participant.name}
                    {participant.sessionOnly && (
                      <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">
                        Session only
                      </span>
                    )}
                  </p>
                  {participant.childName && (
                    <p className="mt-1 text-xs text-slate-500">
                      {participant.childName}
                    </p>
                  )}
                  </div>
                </div>
                <div className="flex shrink-0 gap-1 rounded-xl bg-slate-50 p-1">
                  {(["Present", "Absent", "Not marked"] as const).map(
                    (status) => (
                      <button
                        type="button"
                        disabled={!canWrite}
                        key={status}
                        onClick={() =>
                          void updateAttendance(participant.id, status)
                        }
                        className={`rounded-lg px-2.5 py-1.5 text-[10px] font-bold ${participant.attendance === status ? (status === "Present" ? "bg-emerald-600 text-white" : status === "Absent" ? "bg-rose-600 text-white" : "bg-slate-600 text-white") : "bg-slate-100 text-slate-500 hover:bg-slate-200"}`}
                      >
                        {status}
                      </button>
                    ),
                  )}
                </div>
              </div>
            ))}
            {!filteredParticipants.length && (
              <p className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                No parents match this search.
              </p>
            )}
          </div>
          {error && (
            <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
              {error}
            </p>
          )}
          </div>
        </section>
      )}
      {editing && session && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4">
          <form
            onSubmit={saveDetails}
            className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold text-slate-900">
                Edit PPEP session
              </h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label>
                <span className="label">Session date *</span>
                <input
                  required
                  type="date"
                  className="input"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </label>
              <label>
                <span className="label">Session title *</span>
                <input
                  required
                  className="input"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </label>
              <label className="sm:col-span-2">
                <span className="label">Topic</span>
                <input
                  className="input"
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                />
              </label>
              <label className="sm:col-span-2">
                <span className="label">Notes</span>
                <textarea
                  className="input min-h-24"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </label>
              <label className="sm:col-span-2">
                <span className="label">Overall feedback</span>
                <textarea
                  className="input min-h-24"
                  value={overallFeedback}
                  onChange={(event) => setOverallFeedback(event.target.value)}
                  placeholder="Summarize the overall session outcome and feedback..."
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end">
              <button disabled={busy} className="btn-primary">
                <Save size={15} /> {busy ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}
      {addParentOpen && session && (
        <div
          className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4"
          onClick={() => setAddParentOpen(false)}
        >
          <section
            className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Add parent to attendance
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Choose a parent to add to this session.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddParentOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500"
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>
            <input
              autoFocus
              className="input mt-4"
              placeholder="Search parent name"
              value={parentQuery}
              onChange={(event) => setParentQuery(event.target.value)}
            />
            <select className="input mt-2" value={parentSectionFilter} onChange={(event) => setParentSectionFilter(event.target.value)}>
              <option value="">All sections</option>
              {sectionOptions.map((section) => <option key={section} value={section}>{section}</option>)}
            </select>
            <div className="mt-3 max-h-72 space-y-1 overflow-y-auto">
              {parents
                .filter((parent) =>
                  parent.fullName
                    .toLowerCase()
                    .includes(parentQuery.toLowerCase()),
                )
                .filter((parent) => !parentSectionFilter || parentBelongsToSection(parent, parentSectionFilter))
                .map((parent) => {
                  const added = session.participants.some(
                    (participant) => participant.parentId === parent.id,
                  );
                  return (
                    <button
                      type="button"
                      key={parent.id}
                      disabled={added}
                      onClick={() => void addParent(parent)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-100 px-3 py-2 text-left text-sm hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span>
                        <span className="block font-semibold">
                          {parent.fullName || "Unnamed parent"}
                        </span>
                        {parent.childName && (
                          <span className="block text-xs text-slate-500">
                            {parent.childName}
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-slate-500">
                        {added ? "Added" : "Add"}
                      </span>
                    </button>
                  );
                })}
            </div>
            <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/50 p-4">
              <h3 className="font-bold text-slate-900">Add new parent for this session</h3>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <input className="input" value={newParentName} onChange={(event) => setNewParentName(event.target.value)} placeholder="Parent name" />
                <input className="input" value={newParentChild} onChange={(event) => setNewParentChild(event.target.value)} placeholder="Child name" />
                <input className="input" value={newParentClass} onChange={(event) => setNewParentClass(event.target.value)} placeholder="Class" />
              </div>
              <button type="button" onClick={() => void addNewParent()} disabled={!newParentName.trim()} className="btn-secondary mt-3"><Plus size={14} /> Add new parent</button>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
