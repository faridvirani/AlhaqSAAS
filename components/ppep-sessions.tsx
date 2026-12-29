"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, CheckCircle2, ChevronRight, Download, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { Empty, PageHeader } from "@/components/ui";
import { PpepParent, PpepParticipant, PpepSession } from "@/lib/data";
import {
  deletePpepSession,
  savePpepSession,
  subscribePpepParents,
  subscribePpepSessions,
} from "@/lib/realtime-data";
import {
  hasPortfolioWriteAccess,
  useCurrentPerson,
} from "@/lib/use-current-person";
import { printPpepSessionReport } from "@/lib/ppep-report";

const today = () => new Date().toISOString().slice(0, 10);
const parentLabel = (parent: PpepParent) => parent.fullName || "Unnamed parent";
const sectionOptions = ["IBT-KG-II (ECD section)", "1-3 (LPS section)", "4-7 (UPS section)", "8-HRE-I (Step Section)", "HRE-II (HRE)"];
const parentSection = (value = "") => {
  const normalized = value.trim().toUpperCase().replace(/\s+/g, " ");
  if (["IBTEDA", "NURSERY", "KG I", "KG-I", "KG-1", "KG 1", "KG II", "KG-II", "KG-2", "KG 2", "IBT", "ECD"].some((name) => normalized.includes(name))) return "IBT-KG-II (ECD section)";
  const classNumber = normalized.match(/(?:CLASS\s*)?(\d+)/)?.[1] ? Number(normalized.match(/(?:CLASS\s*)?(\d+)/)?.[1]) : null;
  if (classNumber !== null && classNumber >= 1 && classNumber <= 3) return "1-3 (LPS section)";
  if (classNumber !== null && classNumber >= 4 && classNumber <= 7) return "4-7 (UPS section)";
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
const sectionShortName = (section: string) => {
  if (section.includes("ECD")) return "ECD";
  if (section.includes("LPS")) return "LPS";
  if (section.includes("UPS")) return "UPS";
  if (section.includes("Step")) return "STEP";
  if (section.includes("HRE")) return "HRE";
  return section;
};
const participantStudents = (participant: PpepParticipant, parent?: PpepParent) => {
  const studentIds = participant.studentIds?.length ? participant.studentIds : parent?.studentIds || [];
  const children = String(participant.childName || "")
    .split(/\s*\|\s*/)
    .map((child) => child.trim())
    .filter(Boolean);
  const classes = String(participant.className || parent?.className || "")
    .split(/\s*\|\s*/)
    .map((value) => value.trim())
    .filter(Boolean);
  const count = Math.max(studentIds.length, children.length, classes.length, 1);
  return Array.from({ length: count }, (_, index) => ({
    key: studentIds[index] || `${participant.id}-${index}`,
    className: classes[index] || classes[0] || "",
  }));
};
const participantStudentKeys = (participant: PpepParticipant, parent?: PpepParent) =>
  participantStudents(participant, parent).map((student) => student.key);
const effectiveSelectedSections = (session: PpepSession, parents: PpepParent[]) => {
  if (session.selectedSections?.length) return session.selectedSections;
  return sectionOptions.filter((section) => Boolean(session.participants.length) && session.participants.every((participant) =>
    participantStudents(participant, parents.find((parent) => parent.id === participant.parentId))
      .some((student) => parentSection(student.className) === section),
  ));
};
const sessionSectionNames = (session: PpepSession, parents: PpepParent[]) => {
  const selected = effectiveSelectedSections(session, parents);
  if (selected.length) return selected;
  return Array.from(new Set(
    (session.participants || []).flatMap((participant) => participantStudents(
      participant,
      parents.find((parent) => parent.id === participant.parentId),
    ).map((student) => parentSection(student.className))),
  )).filter((section) => sectionOptions.includes(section));
};
const uniqueSessionStudentKeys = (session: PpepSession, parents: PpepParent[]) => new Set(
  (session.participants || []).flatMap((participant) => {
    const parent = parents.find((item) => item.id === participant.parentId);
    return participantStudents(participant, parent)
      .filter((student) => !effectiveSelectedSections(session, parents).length || effectiveSelectedSections(session, parents).includes(parentSection(student.className)))
      .map((student) => student.key);
  }),
);
const sectionAttendanceSummary = (session: PpepSession, parents: PpepParent[]) => sessionSectionNames(session, parents).map((section) => {
  const total = new Set<string>();
  const present = new Set<string>();
  (session.participants || []).forEach((participant) => {
    const parent = parents.find((item) => item.id === participant.parentId);
    participantStudents(participant, parent)
      .filter((student) => parentSection(student.className) === section)
      .forEach((student) => {
        total.add(student.key);
        if (participant.attendance === "Present") present.add(student.key);
      });
    });
  return {
    label: sectionShortName(section),
    present: present.size,
    total: total.size,
  };
});

export function PpepSessions() {
  const router = useRouter();
  const { person, loading: personLoading } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "ppep");
  const [sessions, setSessions] = useState<PpepSession[]>([]);
  const [parents, setParents] = useState<PpepParent[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [date, setDate] = useState(today());
  const [title, setTitle] = useState("");
  const [speakerName, setSpeakerName] = useState("");
  const [mediaLink, setMediaLink] = useState("");
  const [topic, setTopic] = useState("");
  const [notes, setNotes] = useState("");
  const [overallFeedback, setOverallFeedback] = useState("");
  const [participants, setParticipants] = useState<PpepParticipant[]>([]);
  const [allParents, setAllParents] = useState(false);
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [newParentName, setNewParentName] = useState("");
  const [newParentContact, setNewParentContact] = useState("");
  const [newParentChild, setNewParentChild] = useState("");
  const [newParentClass, setNewParentClass] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => subscribePpepSessions(setSessions, setError), []);
  useEffect(() => subscribePpepParents(setParents, setError), []);
  useEffect(() => {
    if (!selectedId && sessions[0]?.id) setSelectedId(sessions[0].id);
  }, [selectedId, sessions]);

  const selectedSession = (() => {
    const session = sessions.find((item) => item.id === selectedId);
    if (!session) return null;
    return {
      ...session,
      participants: session.participants.map((participant) => {
        const parent = parents.find((item) => item.id === participant.parentId);
        const storedChildName = participant.childName || parent?.childName || "";
        const embeddedClass = storedChildName.match(/\s*·\s*Class:\s*(.*)$/i)?.[1] || "";
        const rawChildName = storedChildName.replace(/\s*·\s*Class:\s*.*$/i, "").trim();
        const className = participant.className || parent?.className || embeddedClass;
        const childName = [
          rawChildName,
          className && !rawChildName.includes(`Class: ${className}`)
            ? className
            : "",
        ]
          .filter(Boolean)
          .join(" · ");
        return {
          ...participant,
          childName: childName || className,
          className,
          studentIds: participant.studentIds || parent?.studentIds || [],
        };
      }),
    };
  })();
  const totalParticipants = sessions.reduce((sum, session) => sum + session.participants.length, 0);
  const totalPresent = sessions.reduce((sum, session) => sum + session.participants.filter((participant) => participant.attendance === "Present").length, 0);
  const attendanceRate = totalParticipants ? Math.round((totalPresent / totalParticipants) * 100) : 0;
  const formatDate = (value: string) => new Date(`${value}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  function openCreate() {
    setEditingSessionId(null);
    setDate(today());
    setTitle("");
    setSpeakerName("");
    setMediaLink("");
    setTopic("");
    setNotes("");
    setOverallFeedback("");
    setParticipants([]);
    setAllParents(false);
    setSelectedSections([]);
    setError("");
    setFormOpen(true);
  }
  function openEdit(session: PpepSession) {
    setEditingSessionId(session.id);
    setDate(session.date);
    setTitle(session.title);
    setSpeakerName(session.speakerName || "");
    setMediaLink(session.audioVideoLink || session.picturesLink || "");
    setTopic(session.topic || "");
    setNotes(session.notes || "");
    setOverallFeedback(session.overallFeedback || "");
    const selected = session.selectedSections?.length
      ? session.selectedSections
      : Array.from(new Set((session.participants || []).map((participant) => parentSection(participant.className || "")).filter((section) => sectionOptions.includes(section))));
    const existingByParent = new Map((session.participants || []).filter((participant) => !participant.sessionOnly && participant.parentId).map((participant) => [participant.parentId as string, participant]));
    const refreshedParticipants = [
      ...(session.participants || []).filter((participant) => participant.sessionOnly),
      ...parents
        .filter((parent) => selected.some((section) => parentBelongsToSection(parent, section)))
        .map((parent) => {
          const existing = existingByParent.get(parent.id);
          return {
            id: `parent-${parent.id}`,
            parentId: parent.id,
            name: parentLabel(parent),
            contact: parent.primaryMobile || parent.email || "",
            childName: parent.childName,
            className: parent.className,
            studentIds: parent.studentIds,
            attendance: existing?.attendance || "Not marked" as const,
          };
        }),
    ];
    setParticipants(refreshedParticipants);
    setAllParents(false);
    setSelectedSections(selected);
    setError("");
    setFormOpen(true);
  }
  function toggleAllParents(checked: boolean) {
    setAllParents(checked);
    setSelectedSections(checked ? sectionOptions : []);
    setParticipants((current) =>
      checked
        ? [
            ...current.filter((item) => item.sessionOnly),
            ...parents.map((parent) => ({
              id: `parent-${parent.id}`,
              parentId: parent.id,
              name: parentLabel(parent),
              contact: parent.primaryMobile || parent.email || "",
              childName: [
                parent.childName,
                parent.className ? `Class: ${parent.className}` : "",
              ]
                .filter(Boolean)
                .join(" · "),
              className: parent.className,
              studentIds: parent.studentIds,
              attendance: "Not marked" as const,
            })),
          ]
        : current.filter((item) => item.sessionOnly),
    );
  }
  function toggleSection(section: string, checked: boolean) {
    setSelectedSections((current) => checked ? [...current, section] : current.filter((item) => item !== section));
    setParticipants((current) => {
      const sessionOnly = current.filter((item) => item.sessionOnly);
      const selectedParentIds = new Set(current.filter((item) => !item.sessionOnly).map((item) => item.parentId));
      parents.filter((parent) => parentBelongsToSection(parent, section)).forEach((parent) => checked ? selectedParentIds.add(parent.id) : selectedParentIds.delete(parent.id));
      return [...sessionOnly, ...parents.filter((parent) => selectedParentIds.has(parent.id)).map((parent) => ({
        id: `parent-${parent.id}`, parentId: parent.id, name: parentLabel(parent), contact: parent.primaryMobile || parent.email || "",
        childName: parent.childName, className: parent.className, studentIds: parent.studentIds, attendance: "Not marked" as const,
      }))];
    });
  }
  function addOneOffParent() {
    if (!newParentName.trim()) return;
    setParticipants((current) => [
      ...current,
      {
        id: `oneoff-${Date.now()}`,
        name: newParentName.trim(),
        contact: newParentContact.trim(),
        childName: newParentChild.trim(),
        className: newParentClass.trim(),
        attendance: "Not marked",
        sessionOnly: true,
      },
    ]);
    setNewParentName("");
    setNewParentContact("");
    setNewParentChild("");
    setNewParentClass("");
  }
  async function saveSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || !title.trim() || !date) return;
    try {
      setBusy(true);
      setError("");
      const id = await savePpepSession({
        date,
        title: title.trim(),
        speakerName: speakerName.trim(),
        audioVideoLink: mediaLink.trim(),
        picturesLink: mediaLink.trim(),
        topic: topic.trim(),
        notes: notes.trim(),
        overallFeedback: overallFeedback.trim(),
        participants,
        selectedSections: allParents ? sectionOptions : selectedSections,
      }, editingSessionId || undefined);
      setFormOpen(false);
      setEditingSessionId(null);
      setSelectedId(id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save PPEP session.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function updateAttendance(value: string) {
    if (!selectedSession || !canWrite) return;
    const [participantId, status] = value.split(":");
    const updated = selectedSession.participants.map((participant) =>
      participant.id === participantId
        ? {
            ...participant,
            attendance: status as PpepParticipant["attendance"],
          }
        : participant,
    );
    try {
      setError("");
      await savePpepSession(
        {
          date: selectedSession.date,
          title: selectedSession.title,
          speakerName: selectedSession.speakerName || "",
          audioVideoLink: selectedSession.audioVideoLink || "",
          picturesLink: selectedSession.picturesLink || "",
          topic: selectedSession.topic,
          notes: selectedSession.notes,
          overallFeedback: selectedSession.overallFeedback || "",
          participants: updated,
        },
        selectedSession.id,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update attendance.",
      );
    }
  }
  async function removeSession() {
    if (
      !selectedSession ||
      !canWrite ||
      !window.confirm("Delete this PPEP session and its attendance?")
    )
      return;
    try {
      await deletePpepSession(selectedSession.id);
      setSelectedId("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete session.",
      );
    }
  }
  async function removeSessionById(id: string, title: string) {
    if (!canWrite || !window.confirm(`Delete "${title}" and its attendance?`)) return;
    try {
      setError("");
      await deletePpepSession(id);
      if (selectedId === id) setSelectedId("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete session.");
    }
  }
  async function createReport(session: PpepSession) {
    try {
      const attendingParticipants = session.participants.filter((participant) => participant.attendance === "Present");
      const studentKeys = new Set<string>();
      attendingParticipants.forEach((participant) => {
        const parent = parents.find((item) => item.id === participant.parentId || item.fullName === participant.name);
        participantStudents(participant, parent).forEach((student) => studentKeys.add(student.key));
      });
      await printPpepSessionReport({ ...session, participants: attendingParticipants }, parents, studentKeys.size);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create PDF report.");
    }
  }

  return (
    <AppShell>
      <PageHeader
        title="PPEP Parent Sessions"
        subtitle="Create parent sessions, manage participants, and record attendance."
        action={
          canWrite ? (
            <button type="button" onClick={openCreate} className="btn-primary">
              <Plus size={16} /> New session
            </button>
          ) : undefined
        }
      />
      {!personLoading && person && (
        <section className="mb-5 overflow-hidden rounded-2xl bg-slate-950 p-5 text-white shadow-sm sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-blue-300">Parent engagement workspace</p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Plan, host, and follow up with confidence.</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Keep every PPEP session, parent, and attendance record together in one clear workspace.</p>
            </div>
            <div className="grid min-w-[245px] grid-cols-3 divide-x divide-slate-700 rounded-xl border border-slate-700 bg-white/5 p-3 text-center">
              <div className="px-3"><p className="text-2xl font-bold">{sessions.length}</p><p className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">Sessions</p></div>
              <div className="px-3"><p className="text-2xl font-bold">{totalParticipants}</p><p className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">Invited</p></div>
              <div className="px-3"><p className="text-2xl font-bold text-emerald-300">{attendanceRate}%</p><p className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">Attendance</p></div>
            </div>
          </div>
        </section>
      )}
      {personLoading ? (
        <p className="text-sm text-slate-500">Checking PPEP access...</p>
      ) : !person ? (
        <section className="card p-6">
          <Empty text="Your account could not be loaded." />
        </section>
      ) : (
        <div className="grid gap-5">
          <section className="card overflow-hidden border-slate-200 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 p-4">
              <div><h2 className="font-bold text-slate-900">Session library</h2>
              <p className="mt-1 text-xs text-slate-500">
                {sessions.length} session{sessions.length === 1 ? "" : "s"}
              </p></div><CalendarDays size={19} className="text-primary" />
            </div>
            {sessions.length ? (
              <div className="divide-y divide-slate-100">
                {sessions.map((session) => {
                  const studentKeys = uniqueSessionStudentKeys(session, parents);
                  const presentStudentKeys = new Set(session.participants
                    .filter((participant) => participant.attendance === "Present")
                    .flatMap((participant) => {
                      const parent = parents.find((item) => item.id === participant.parentId);
                      return participantStudents(participant, parent)
                        .filter((student) => !effectiveSelectedSections(session, parents).length || effectiveSelectedSections(session, parents).includes(parentSection(student.className)))
                        .map((student) => student.key);
                    }));
                  const present = Array.from(presentStudentKeys).filter((key) => studentKeys.has(key)).length;
                  const parentPresent = session.participants.filter(
                    (participant) => participant.attendance === "Present",
                  ).length;
                  const parentTotal = session.participants.length;
                  const childTotal = studentKeys.size;
                  return (
                    <div key={session.id} className={`group flex flex-col items-stretch gap-3 border-l-2 p-4 transition hover:bg-blue-50/70 sm:flex-row sm:items-center ${selectedId === session.id ? "border-primary bg-blue-50/70" : "border-transparent"}`}>
                    <button type="button" onClick={() => router.push(`/portfolio/ppep/session?sessionId=${encodeURIComponent(session.id)}`)} className="min-w-0 flex-1 text-left">
                      <div className="min-w-0">
                        <div>
                          <p className="font-bold text-slate-900">
                            {session.title}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {formatDate(session.date)}
                            {session.speakerName ? ` · Speaker: ${session.speakerName}` : ""}
                            {session.topic ? ` · Topic: ${session.topic}` : ""}
                          </p>
                          {sectionAttendanceSummary(session, parents).length > 0 && <p className="mt-2 break-words text-[11px] font-semibold text-blue-700">
                            Sections: {sectionAttendanceSummary(session, parents).map(({ label, present, total }) => `${label} ${present}/${total}`).join("  ·  ")}
                          </p>}
                          {(session.audioVideoLink || session.picturesLink) && <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold">
                            <a href={session.audioVideoLink || session.picturesLink} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()} className="rounded-full bg-violet-50 px-2.5 py-1 text-violet-700 hover:bg-violet-100">Photos &amp; Videos</a>
                          </div>}
                        </div>
                      </div>
                    </button>
                    <div className="flex w-full shrink-0 items-center justify-between gap-2 sm:w-auto sm:justify-end">
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1.5 text-center text-[10px] font-bold text-emerald-700">
                        {present}/{childTotal} students · {parentPresent}/{parentTotal} parents
                      </span>
                      <ChevronRight size={15} className="text-slate-300 transition group-hover:text-primary" />
                      <div className="flex items-center gap-1 border-l border-slate-200 pl-2"><button type="button" onClick={() => createReport(session)} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 transition hover:bg-blue-50 hover:text-primary" aria-label={`Create PDF report for ${session.title}`} title="Create PDF report"><Download size={16} /></button>{canWrite && <><button type="button" onClick={() => openEdit(session)} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 transition hover:bg-blue-50 hover:text-primary" aria-label={`Edit ${session.title}`} title="Edit session"><Pencil size={16} /></button><button type="button" onClick={() => void removeSessionById(session.id, session.title)} className="grid h-9 w-9 place-items-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600" aria-label={`Delete ${session.title}`} title="Delete session"><Trash2 size={16} /></button></>}</div>
                    </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <Empty text="No PPEP sessions created yet." />
            )}
          </section>
          {selectedSession ? (
            <section className="card hidden p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                    Parent session
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900">
                    {selectedSession.title}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {selectedSession.date}
                    {selectedSession.topic ? ` · ${selectedSession.topic}` : ""}
                  </p>
                  {selectedSession.notes && (
                    <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">
                      {selectedSession.notes}
                    </p>
                  )}
                  {selectedSession.overallFeedback && (
                    <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">
                      <span className="font-semibold text-slate-800">Overall feedback: </span>
                      {selectedSession.overallFeedback}
                    </p>
                  )}
                </div>
                {canWrite && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={removeSession}
                      className="btn-secondary text-rose-600 hover:border-rose-200 hover:bg-rose-50"
                    >
                      <Trash2 size={15} /> Delete session
                    </button>
                  </div>
                )}
              </div>
              <div className="mt-5 flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-bold text-slate-900"><CheckCircle2 size={17} className="text-emerald-600" />
                  Participants & attendance
                </h3>
                <span className="text-xs text-slate-500">
                  {selectedSession.participants.length} parent
                  {selectedSession.participants.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="mt-3 space-y-2">
                {selectedSession.participants.map((participant) => (
                  <div
                    key={participant.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 p-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {participant.name}
                        {participant.sessionOnly && (
                          <span className="ml-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] text-amber-700">
                            Session only
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {participant.childName
                          ? participant.childName
                          : ""}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      {(["Present", "Absent", "Not marked"] as const).map(
                        (status) => (
                          <button
                            type="button"
                            disabled={!canWrite}
                            key={status}
                            onClick={() =>
                              void updateAttendance(
                                `${participant.id}:${status}`,
                              )
                            }
                            className={`rounded-lg px-2.5 py-1.5 text-[10px] font-bold ${participant.attendance === status ? (status === "Present" ? "bg-emerald-600 text-white" : status === "Absent" ? "bg-rose-600 text-white" : "bg-slate-600 text-white") : "bg-slate-100 text-slate-500 hover:bg-slate-200"}`}
                          >
                            {status === "Not marked" ? "Not marked" : status}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                ))}
                {selectedSession.participants.length === 0 && (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                    No parents added to this session yet.
                  </p>
                )}
              </div>
              {error && (
                <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                  {error}
                </p>
              )}{" "}
            </section>
          ) : null}
        </div>
      )}
      {formOpen && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4">
          <form
            onSubmit={saveSession}
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {editingSessionId ? "Edit PPEP session" : "Create PPEP session"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Participants are saved for this session only.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500"
                aria-label="Close"
              >
                <X size={16} />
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
                <span className="label">Session Type *</span>
                <input
                  required
                  className="input"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Parent awareness session"
                />
              </label>
              <label>
                <span className="label">Speaker Name</span>
                <input
                  className="input"
                  value={speakerName}
                  onChange={(event) => setSpeakerName(event.target.value)}
                  placeholder="Enter speaker name"
                />
              </label>
              <label>
                <span className="label">Photos &amp; Videos Folder Link</span>
                <input
                  type="url"
                  className="input"
                  value={mediaLink}
                  onChange={(event) => setMediaLink(event.target.value)}
                  placeholder="https://drive.google.com/..."
                />
              </label>
              <label>
                <span className="label">Topic</span>
                <input
                  className="input"
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  placeholder="Session topic"
                />
              </label>
              <label className="sm:col-span-2">
                <span className="label">Notes</span>
                <textarea
                  className="input min-h-20"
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
            <section className="mt-5 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
              <div className="flex items-start gap-3"><Users size={18} className="mt-0.5 text-primary" /><div><h3 className="font-bold text-slate-900">Choose parent sections</h3><p className="mt-1 text-xs text-slate-500">Select one or more sections to add their parents to this session.</p></div></div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {sectionOptions.map((section) => <label key={section} className="flex cursor-pointer items-center gap-3 rounded-lg border border-white bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 shadow-sm"><input type="checkbox" checked={selectedSections.includes(section)} onChange={(event) => toggleSection(section, event.target.checked)} className="h-4 w-4 accent-blue-600" /><span>{section}</span></label>)}
              </div>
            </section>
            <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50/50 p-4">
              <h3 className="font-bold text-slate-900">
                Add new parent for this session only
              </h3>
              <div className="mt-3 grid gap-2 sm:grid-cols-4">
                <input
                  className="input"
                  value={newParentName}
                  onChange={(event) => setNewParentName(event.target.value)}
                  placeholder="Parent name"
                />
                <input
                  className="input"
                  value={newParentContact}
                  onChange={(event) => setNewParentContact(event.target.value)}
                  placeholder="Contact"
                />
                <input
                  className="input"
                  value={newParentChild}
                  onChange={(event) => setNewParentChild(event.target.value)}
                  placeholder="Child name"
                />
                <input
                  className="input"
                  value={newParentClass}
                  onChange={(event) => setNewParentClass(event.target.value)}
                  placeholder="Section / class"
                />
              </div>
              <button
                type="button"
                onClick={addOneOffParent}
                disabled={!newParentName.trim()}
                className="btn-secondary mt-3"
              >
                <Plus size={14} /> Add to session
              </button>
            </div>
            <div className="mt-4 space-y-4">
              {Array.from(participants.reduce((groups, participant) => { const section = parentSection(participant.className); groups.set(section, [...(groups.get(section) || []), participant]); return groups; }, new Map<string, PpepParticipant[]>())).map(([section, sectionParticipants]) => (
                <div key={section}>
                  <div className="mb-2 flex items-center justify-between"><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">{section}</p><span className="text-[10px] font-semibold text-slate-400">{sectionParticipants.length} parent{sectionParticipants.length === 1 ? "" : "s"}</span></div>
                  <div className="space-y-2 rounded-xl border border-slate-100 p-2">
                    {sectionParticipants.map((participant) => (
                      <div key={participant.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                        <span>{participant.name}{participant.sessionOnly && <span className="ml-2 text-[10px] text-amber-700">Session only</span>}</span>
                        <button type="button" onClick={() => setParticipants((current) => current.filter((item) => item.id !== participant.id))} className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${participant.name}`}><X size={15} /></button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {error && (
              <p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                {error}
              </p>
            )}
            <div className="sticky bottom-[-20px] z-10 -mx-5 -mb-5 mt-5 flex justify-end gap-3 border-t border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button disabled={busy} className="btn-primary">
                {busy ? "Saving..." : editingSessionId ? "Update session" : "Create session"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
