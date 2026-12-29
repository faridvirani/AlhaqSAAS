"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Users, X } from "lucide-react";
import { defaultAcademicClassSections, HrRecord } from "@/lib/data";
import { saveClassTeacherAssignment, subscribeAcademicClassSections, subscribeClassTeacherAssignments, subscribeStaffDirectory } from "@/lib/realtime-data";
import { hasAcademicAccess, hasAcademicWriteAccess, useCurrentPerson } from "@/lib/use-current-person";
import { Empty } from "@/components/ui";
import { SecureImage } from "@/components/secure-image";

const isTeacher = (record: HrRecord) =>
  record.category.split(",").some((category) => category.trim().toLowerCase() === "teacher");

const teacherPhoto = (record: HrRecord) => {
  const source = record.photoUrl?.trim();
  const driveId = source?.match(/(?:[?&]id=|\/d\/)([-\w]{10,})/)?.[1];
  return driveId ? `https://drive.google.com/thumbnail?id=${driveId}&sz=w320` : source;
};

const SEARCH_SUGGESTION_LIMIT = 5;

function TeacherAvatar({ record, className = "h-9 w-9" }: { record: HrRecord; className?: string }) {
  const name = [record.firstName, record.fatherName, record.surname].filter(Boolean).join(" ");
  const initials = name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("") || "T";
  const photo = teacherPhoto(record);
  return (
    <span className={`relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-blue-50 text-[10px] font-bold text-blue-700 ${className}`}>
      {initials}
      {photo && <SecureImage src={photo} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
    </span>
  );
}

export function AcademicTeachers({ classes }: { classes: { id: string; name: string }[] }) {
  const { person, loading: accessLoading } = useCurrentPerson();
  const canView = hasAcademicAccess(person);
  const canAssign = hasAcademicWriteAccess(person);
  const [records, setRecords] = useState<HrRecord[]>([]);
  const [classSections, setClassSections] = useState(defaultAcademicClassSections);
  const [query, setQuery] = useState("");
  const [pickerQueries, setPickerQueries] = useState<Record<string, string>>({});
  const [openPickerClassId, setOpenPickerClassId] = useState("");
  const [openSectionPickerKey, setOpenSectionPickerKey] = useState("");
  const [sectionPickerQuery, setSectionPickerQuery] = useState("");
  const [sectionPickerTeacherOrder, setSectionPickerTeacherOrder] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [tab, setTab] = useState<"teachers" | "class-teachers">("teachers");
  const [assignments, setAssignments] = useState<Record<string, string[]>>({});
  const [draftAssignments, setDraftAssignments] = useState<Record<string, string[]>>({});
  const [assignmentsLoaded, setAssignmentsLoaded] = useState(false);
  const [savingClassId, setSavingClassId] = useState("");
  const [zoomedPhoto, setZoomedPhoto] = useState<{ name: string; url: string } | null>(null);

  useEffect(() => {
    if (!canView) return;
    return subscribeStaffDirectory(setRecords, setError);
  }, [canView]);
  useEffect(() => {
    if (!canView) return;
    return subscribeAcademicClassSections(setClassSections, setError);
  }, [canView]);
  useEffect(() => {
    if (!canView) return;
    return subscribeClassTeacherAssignments((items) => {
      setAssignments(items);
      setDraftAssignments(items);
      setAssignmentsLoaded(true);
    }, (message) => {
      setError(message);
      setAssignmentsLoaded(true);
    });
  }, [canView]);

  const allTeachers = useMemo(() => records
    .filter(isTeacher)
    .sort((left, right) =>
      `${left.firstName} ${left.surname}`.localeCompare(`${right.firstName} ${right.surname}`),
    ), [records]);

  const teachers = useMemo(() => {
    const search = query.trim().toLowerCase();
    return allTeachers
      .filter((record) =>
        `${record.firstName} ${record.fatherName} ${record.surname} ${record.occupation}`
          .toLowerCase()
          .includes(search),
      );
  }, [allTeachers, query]);

  const classGroups = useMemo(() => [
    ...classSections.map((group) => ({
      id: group.id,
      name: group.name,
      classes: classes.filter((classItem) => group.classIds.includes(classItem.id)),
    })),
    { id: "other", name: "Other", classes: classes.filter((classItem) => !classSections.some((group) => group.classIds.includes(classItem.id))) },
  ].filter((group) => group.classes.length > 0), [classes, classSections]);

  async function saveSectionAssignments(group: { id: string; name: string; classes: { id: string; name: string }[] }) {
    const savingId = `section-${group.id}-save`;
    const keys = [
      `section-${group.id}-lc`,
      `section-${group.id}-ac`,
      ...group.classes.map((classItem) => classItem.id),
    ];
    const sectionAssignments = keys.map((key) => ({
      key,
      teacherIds: draftAssignments[key] ?? assignments[key] ?? [],
    }));
    try {
      setSavingClassId(savingId);
      setError("");
      setSuccess("");
      await Promise.all(sectionAssignments.map(({ key, teacherIds }) => saveClassTeacherAssignment(key, teacherIds)));
      setAssignments((current) => {
        const next = { ...current };
        sectionAssignments.forEach(({ key, teacherIds }) => {
          if (teacherIds.length) next[key] = teacherIds;
          else delete next[key];
        });
        return next;
      });
      setSuccess(`${group.name} section assignments saved.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to save ${group.name} section assignments.`);
    } finally {
      setSavingClassId("");
    }
  }

  async function saveSchoolLeadership() {
    const keys = ["academic-ht", "academic-aht"];
    const leadershipAssignments = keys.map((key) => ({ key, teacherIds: draftAssignments[key] ?? assignments[key] ?? [] }));
    try {
      setSavingClassId("academic-leadership-save");
      setError("");
      setSuccess("");
      await Promise.all(leadershipAssignments.map(({ key, teacherIds }) => saveClassTeacherAssignment(key, teacherIds)));
      setAssignments((current) => {
        const next = { ...current };
        leadershipAssignments.forEach(({ key, teacherIds }) => {
          if (teacherIds.length) next[key] = teacherIds;
          else delete next[key];
        });
        return next;
      });
      setSuccess("HT and AHT assignments saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save HT and AHT assignments.");
    } finally {
      setSavingClassId("");
    }
  }

  if (accessLoading) return <p className="text-sm text-slate-500">Checking Academic access...</p>;
  if (!canView) return <section className="card p-6 text-sm text-slate-600">Academic access is required to view teachers.</section>;

  return (
    <>
    <div className="card grid grid-cols-2 gap-1 p-1">
      <button type="button" onClick={() => setTab("teachers")} className={`rounded-lg px-4 py-3 text-sm font-bold ${tab === "teachers" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>Teachers</button>
      <button type="button" onClick={() => setTab("class-teachers")} className={`rounded-lg px-4 py-3 text-sm font-bold ${tab === "class-teachers" ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>REC Academic leadership</button>
    </div>
    {tab === "teachers" ? (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><Users size={19} /></span>
          <div>
            <h2 className="font-bold text-slate-900">Teacher Directory</h2>
            <p className="text-xs text-slate-500">{teachers.length} teacher{teachers.length === 1 ? "" : "s"}</p>
          </div>
        </div>
        <label className="relative block w-full sm:max-w-sm">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className="input h-10 w-full pl-9" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search teachers..." aria-label="Search teachers" />
        </label>
      </div>
      {error ? <p role="alert" className="m-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : teachers.length ? (
        <div className="divide-y divide-slate-100">
          {teachers.map((record) => {
            const name = [record.firstName, record.fatherName, record.surname].filter(Boolean).join(" ");
            const photo = teacherPhoto(record);
            return (
              <article key={record.id} className="flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50">
                {photo ? (
                  <button type="button" onClick={() => setZoomedPhoto({ name: name || "Teacher", url: photo })} aria-label={`Zoom photo of ${name || "teacher"}`} className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-blue-50 text-xs font-bold text-blue-700 transition hover:scale-105 hover:ring-2 hover:ring-blue-200">
                    {name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("") || "T"}
                    <SecureImage src={photo} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} />
                  </button>
                ) : (
                  <span className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-blue-50 text-xs font-bold text-blue-700">
                    {name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("") || "T"}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">{name || "Unnamed teacher"}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{record.occupation || "Teacher"}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${record.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                  {record.active ? "Active" : "Inactive"}
                </span>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="p-6"><Empty text={query.trim() ? "No teachers match your search." : "No records are marked as Teacher in Registration Data yet."} /></div>
      )}
    </section>
    ) : (
      <section className="card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><Users size={19} /></span>
            <div><h2 className="font-bold text-slate-900">REC Academic leadership</h2><p className="text-xs text-slate-500">Assign one or more teachers to each class.</p></div>
          </div>
          {!canAssign && <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">View only</span>}
        </div>
        {error && <p role="alert" className="m-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        {success && <p className="m-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{success}</p>}
        {assignmentsLoaded && <div className={`relative border-b border-blue-100 bg-blue-50/60 px-4 py-4 ${openSectionPickerKey.startsWith("academic-") ? "z-30" : ""}`}>
          <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
            {(["HT", "AHT"] as const).map((role) => {
              const roleKey = `academic-${role.toLowerCase()}`;
              const selectedIds = draftAssignments[roleKey] ?? assignments[roleKey] ?? [];
              const selectedTeachers = selectedIds.map((id) => allTeachers.find((teacher) => teacher.id === id)).filter((teacher): teacher is HrRecord => Boolean(teacher));
              const isMultiple = role === "AHT";
              return <div key={role} className="relative rounded-lg border border-blue-100 bg-white p-1.5" onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setOpenSectionPickerKey("");
                  setSectionPickerQuery("");
                }
              }}>
                <span className="mb-1 block px-1 text-[10px] font-bold uppercase tracking-wide text-blue-800">{role === "HT" ? "Head Teacher (HT)" : "Assistant Head Teacher (AHT)"}</span>
                <span className="flex items-center gap-1.5">
                  <button type="button" className="input flex h-8 min-w-0 flex-1 items-center justify-between gap-2 px-2 text-left text-xs" disabled={!canAssign} aria-expanded={openSectionPickerKey === roleKey} onClick={() => { setOpenSectionPickerKey((current) => current === roleKey ? "" : roleKey); setSectionPickerQuery(""); setSectionPickerTeacherOrder([...allTeachers].sort((left, right) => Number(selectedIds.includes(right.id)) - Number(selectedIds.includes(left.id))).map((teacher) => teacher.id)); }}>
                    <span className="truncate">{selectedTeachers.length ? selectedTeachers.map((teacher) => [teacher.firstName, teacher.fatherName, teacher.surname].filter(Boolean).join(" ") || "Unnamed teacher").join(", ") : "Assign teacher"}</span><span className="shrink-0 text-slate-500">{isMultiple && selectedIds.length ? `${selectedIds.length} selected · ` : ""}⌄</span>
                  </button>
                  {selectedTeachers.length > 0 && <span className="flex shrink-0 -space-x-2">{selectedTeachers.slice(0, 3).map((teacher) => <TeacherAvatar key={teacher.id} record={teacher} className="h-8 w-8 ring-2 ring-white" />)}{selectedTeachers.length > 3 && <span className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 bg-slate-100 text-[9px] font-semibold text-slate-600 ring-2 ring-white">+{selectedTeachers.length - 3}</span>}</span>}
                </span>
                {openSectionPickerKey === roleKey && <div className="absolute left-1.5 right-1.5 top-full z-50 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                  <label className="block border-b border-slate-100 bg-white p-2"><span className="sr-only">Search teachers for {role}</span><span className="relative block"><Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input autoFocus autoComplete="off" className="input h-9 w-full pl-9 text-xs" value={sectionPickerQuery} onChange={(event) => setSectionPickerQuery(event.target.value)} placeholder="Search teachers..." aria-label={`Search teachers for ${role}`} /></span></label>
                  <div className="max-h-56 overflow-y-auto p-1.5">
                    <button type="button" className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-slate-600 hover:bg-slate-50" onClick={() => { setDraftAssignments((current) => ({ ...current, [roleKey]: [] })); setOpenSectionPickerKey(""); }}><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-400">—</span><span>Unassign</span></button>
                    {allTeachers.filter((teacher) => `${teacher.firstName} ${teacher.fatherName} ${teacher.surname} ${teacher.occupation} ${teacher.contactNumber} ${teacher.email}`.toLowerCase().includes(sectionPickerQuery.trim().toLowerCase())).sort((left, right) => sectionPickerTeacherOrder.indexOf(left.id) - sectionPickerTeacherOrder.indexOf(right.id)).slice(0, SEARCH_SUGGESTION_LIMIT).map((teacher) => {
                      const name = [teacher.firstName, teacher.fatherName, teacher.surname].filter(Boolean).join(" ") || "Unnamed teacher";
                      const checked = selectedIds.includes(teacher.id);
                      return <button key={teacher.id} type="button" className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs hover:bg-blue-50 ${checked ? "bg-blue-50" : ""}`} onClick={() => {
                        setDraftAssignments((current) => ({ ...current, [roleKey]: isMultiple ? checked ? selectedIds.filter((id) => id !== teacher.id) : [...selectedIds, teacher.id] : [teacher.id] }));
                        if (!isMultiple) setOpenSectionPickerKey("");
                      }}>
                        {isMultiple ? <input type="checkbox" tabIndex={-1} readOnly checked={checked} className="pointer-events-none" /> : null}
                        <TeacherAvatar record={teacher} className="h-8 w-8" /><span className="min-w-0 flex-1"><span className="block truncate font-medium text-slate-800">{name}</span><span className="block truncate text-[10px] text-slate-500">{teacher.occupation || "Teacher"}</span></span>{!teacher.active && <span className="text-[10px] text-slate-400">Inactive</span>}
                      </button>;
                    })}
                    {!allTeachers.some((teacher) => `${teacher.firstName} ${teacher.fatherName} ${teacher.surname} ${teacher.occupation} ${teacher.contactNumber} ${teacher.email}`.toLowerCase().includes(sectionPickerQuery.trim().toLowerCase())) && <p className="px-2 py-3 text-xs text-slate-500">No teachers match your search.</p>}
                  </div>
                </div>}
              </div>;
            })}
            <button type="button" onClick={() => void saveSchoolLeadership()} disabled={!canAssign || !["academic-ht", "academic-aht"].some((key) => {
              const selected = draftAssignments[key] ?? assignments[key] ?? [];
              const assigned = assignments[key] ?? [];
              return selected.length !== assigned.length || selected.some((id) => !assigned.includes(id));
            }) || Boolean(savingClassId)} className="btn-primary h-10 justify-center px-3 text-xs disabled:opacity-50" aria-label="Save HT and AHT assignments">{savingClassId === "academic-leadership-save" ? "Saving..." : "Save leadership"}</button>
          </div>
        </div>}
        {!assignmentsLoaded ? <p className="p-5 text-sm text-slate-500">Loading class assignments...</p> : (
          <div>
            {classGroups.map((group) => {
              const sectionKeys = [
                `section-${group.id}-lc`,
                `section-${group.id}-ac`,
                ...group.classes.map((classItem) => classItem.id),
              ];
              const sectionChanged = sectionKeys.some((key) => {
                const selected = draftAssignments[key] ?? assignments[key] ?? [];
                const assigned = assignments[key] ?? [];
                return selected.length !== assigned.length || selected.some((id) => !assigned.includes(id));
              });
              const sectionSavingId = `section-${group.id}-save`;
              return (
              <section key={group.name} aria-label={`${group.name} classes`} className={openSectionPickerKey.startsWith(`section-${group.id}-`) ? "relative z-30" : "relative"}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-y border-emerald-100 bg-emerald-50 px-4 py-3 first:border-t-0">
                  <div className="min-w-24">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">{group.name}</h3>
                    <span className="text-xs font-medium text-emerald-700">{group.classes.length} classes</span>
                  </div>
                  <div className="grid w-full gap-2 sm:w-auto sm:grid-cols-2 xl:grid-cols-[repeat(4,minmax(130px,1fr))_auto] sm:items-end">
                    {(["LC", "AC"] as const).map((role) => {
                      const roleKey = `section-${group.id}-${role.toLowerCase()}`;
                      const assignedId = assignments[roleKey]?.[0] || "";
                      const selectedId = draftAssignments[roleKey]?.[0] ?? assignedId;
                      const selectedTeacher = allTeachers.find((teacher) => teacher.id === selectedId);
                      return (
                        <div
                          key={role}
                          className="relative flex min-w-0 items-end gap-1.5 rounded-lg border border-emerald-100 bg-white/90 p-1.5"
                          onBlur={(event) => {
                            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                              setOpenSectionPickerKey("");
                              setSectionPickerQuery("");
                            }
                          }}
                        >
                          <label className="min-w-0 flex-1">
                            <span className="mb-1 block px-1 text-[10px] font-bold uppercase tracking-wide text-emerald-800">{role}</span>
                            <span className="flex items-center gap-1.5">
                              <button
                                type="button"
                                className="input flex h-8 min-w-0 flex-1 items-center justify-between gap-2 px-2 text-left text-xs"
                                disabled={!canAssign || !assignmentsLoaded}
                                aria-expanded={openSectionPickerKey === roleKey}
                                aria-label={`Assign ${role} teacher for ${group.name}`}
                                onClick={() => {
                                  setOpenSectionPickerKey((current) => current === roleKey ? "" : roleKey);
                                  setSectionPickerQuery("");
                                }}
                              >
                                <span className="truncate">{selectedTeacher ? [selectedTeacher.firstName, selectedTeacher.fatherName, selectedTeacher.surname].filter(Boolean).join(" ") || "Unnamed teacher" : selectedId ? "Previously assigned teacher" : `Assign ${role}`}</span>
                                <span className="shrink-0 text-slate-500">⌄</span>
                              </button>
                              {selectedTeacher && <TeacherAvatar record={selectedTeacher} className="h-8 w-8" />}
                            </span>
                          </label>
                          {openSectionPickerKey === roleKey && <div className="absolute left-1.5 right-1.5 top-full z-50 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                            <label className="block border-b border-slate-100 bg-white p-2">
                              <span className="sr-only">Search teachers for {role} in {group.name}</span>
                              <span className="relative block">
                                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input autoFocus autoComplete="off" className="input h-9 w-full pl-9 text-xs" value={sectionPickerQuery} onChange={(event) => setSectionPickerQuery(event.target.value)} placeholder="Search teachers..." aria-label={`Search ${role} teachers for ${group.name}`} />
                              </span>
                            </label>
                            <div className="max-h-56 overflow-y-auto p-1.5">
                              <button type="button" className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-slate-600 hover:bg-slate-50" onClick={() => { setDraftAssignments((current) => ({ ...current, [roleKey]: [] })); setOpenSectionPickerKey(""); }}>
                                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-400">—</span><span>Unassign {role}</span>
                              </button>
                              {selectedId && !allTeachers.some((teacher) => teacher.id === selectedId) && <button type="button" className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs text-slate-600 hover:bg-slate-50" onClick={() => setOpenSectionPickerKey("")}><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-slate-200 bg-slate-50 text-slate-400">?</span><span>Previously assigned teacher</span></button>}
                              {allTeachers.filter((teacher) => `${teacher.firstName} ${teacher.fatherName} ${teacher.surname} ${teacher.occupation} ${teacher.contactNumber} ${teacher.email}`.toLowerCase().includes(sectionPickerQuery.trim().toLowerCase())).slice(0, SEARCH_SUGGESTION_LIMIT).map((teacher) => {
                                const name = [teacher.firstName, teacher.fatherName, teacher.surname].filter(Boolean).join(" ") || "Unnamed teacher";
                                return <button key={teacher.id} type="button" className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-xs hover:bg-blue-50 ${selectedId === teacher.id ? "bg-blue-50" : ""}`} onClick={() => { setDraftAssignments((current) => ({ ...current, [roleKey]: [teacher.id] })); setOpenSectionPickerKey(""); }}>
                                  <TeacherAvatar record={teacher} className="h-8 w-8" />
                                  <span className="min-w-0 flex-1"><span className="block truncate font-medium text-slate-800">{name}</span><span className="block truncate text-[10px] text-slate-500">{teacher.occupation || "Teacher"}</span></span>
                                  {!teacher.active && <span className="text-[10px] text-slate-400">Inactive</span>}
                                </button>;
                              })}
                              {!allTeachers.some((teacher) => `${teacher.firstName} ${teacher.fatherName} ${teacher.surname} ${teacher.occupation} ${teacher.contactNumber} ${teacher.email}`.toLowerCase().includes(sectionPickerQuery.trim().toLowerCase())) && <p className="px-2 py-3 text-xs text-slate-500">No teachers match your search.</p>}
                            </div>
                          </div>}
                        </div>
                      );
                    })}
                    <button type="button" onClick={() => void saveSectionAssignments(group)} disabled={!canAssign || !sectionChanged || Boolean(savingClassId)} className="btn-primary h-10 justify-center px-3 text-xs disabled:opacity-50" aria-label={`Save all assignments for ${group.name}`}>
                      {savingClassId === sectionSavingId ? "Saving..." : "Save section"}
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
            {group.classes.map((classItem) => {
              const assignedIds = assignments[classItem.id] ?? [];
              const selectedIds = draftAssignments[classItem.id] ?? assignedIds;
              const selectedNames = selectedIds.map((id) => {
                const teacher = allTeachers.find((item) => item.id === id);
                return teacher ? [teacher.firstName, teacher.fatherName, teacher.surname].filter(Boolean).join(" ") || "Unnamed teacher" : "Previously assigned teacher";
              });
              const pickerQuery = (pickerQueries[classItem.id] || "").trim().toLowerCase();
              const matchingTeachers = allTeachers.filter((teacher) =>
                `${teacher.firstName} ${teacher.fatherName} ${teacher.surname} ${teacher.occupation} ${teacher.contactNumber} ${teacher.email}`
                  .toLowerCase()
                  .includes(pickerQuery),
              );
              const visibleMatchingTeachers = matchingTeachers.slice(0, SEARCH_SUGGESTION_LIMIT);
              return (
                <div key={classItem.id} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,0.7fr)_minmax(0,1.5fr)] sm:items-start">
                  <div className="pt-2"><p className="text-sm font-bold text-slate-900">{classItem.name}</p><p className="text-xs text-slate-500">{assignedIds.length} teacher{assignedIds.length === 1 ? "" : "s"} assigned</p></div>
                  <div
                    className="relative min-w-0"
                    aria-label={`Assign teachers to ${classItem.name}`}
                    onBlur={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                        setOpenPickerClassId("");
                        setPickerQueries((current) => ({ ...current, [classItem.id]: "" }));
                      }
                    }}
                  >
                    <button type="button" onClick={() => {
                      setOpenPickerClassId((current) => current === classItem.id ? "" : classItem.id);
                      setPickerQueries((current) => ({ ...current, [classItem.id]: "" }));
                    }} className="input flex min-h-10 w-full items-center justify-between gap-2 py-2 text-left text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        {selectedIds.length > 0 && <span className="flex shrink-0 items-center -space-x-2">{selectedIds.slice(0, 3).map((id) => {
                          const teacher = allTeachers.find((item) => item.id === id);
                          return teacher ? <TeacherAvatar key={id} record={teacher} className="h-7 w-7 ring-2 ring-white" /> : <span key={id} className="grid h-7 w-7 place-items-center rounded-full border border-slate-200 bg-slate-100 text-[10px] font-bold text-slate-500 ring-2 ring-white">?</span>;
                        })}{selectedIds.length > 3 && <span className="grid h-7 w-7 place-items-center rounded-full border border-slate-200 bg-slate-100 text-[9px] font-semibold text-slate-600 ring-2 ring-white">+{selectedIds.length - 3}</span>}</span>}
                        <span className="truncate">{selectedNames.length ? selectedNames.join(", ") : "Select teachers..."}</span>
                      </span>
                      <span className="shrink-0 text-xs text-slate-500">{selectedIds.length} selected</span>
                    </button>
                    {openPickerClassId === classItem.id && <div className="absolute left-0 right-0 z-30 mt-1 max-h-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                      <label className="sticky top-0 block border-b border-slate-100 bg-white p-2">
                        <span className="sr-only">Search teachers for {classItem.name}</span>
                        <span className="relative block">
                          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            autoFocus
                            autoComplete="off"
                            className="input h-10 w-full pl-9 text-sm"
                            value={pickerQueries[classItem.id] || ""}
                            onChange={(event) => setPickerQueries((current) => ({ ...current, [classItem.id]: event.target.value }))}
                            placeholder="Search teachers by name, role, phone, or email..."
                            aria-label={`Search teachers for ${classItem.name}`}
                          />
                        </span>
                      </label>
                      <div className="max-h-64 overflow-y-auto p-2">
                      {selectedIds.filter((id) => !allTeachers.some((teacher) => teacher.id === id)).map((id) => (
                        <label key={id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-600 hover:bg-slate-50">
                          <input type="checkbox" checked disabled={!canAssign || !assignmentsLoaded} onChange={() => setDraftAssignments((current) => ({ ...current, [classItem.id]: selectedIds.filter((selected) => selected !== id) }))} />
                          Previously assigned teacher
                        </label>
                      ))}
                      {visibleMatchingTeachers.map((teacher) => {
                        const checked = selectedIds.includes(teacher.id);
                        const name = [teacher.firstName, teacher.fatherName, teacher.surname].filter(Boolean).join(" ") || "Unnamed teacher";
                        const photo = teacherPhoto(teacher);
                        const initials = name.split(/\s+/).map((part) => part[0]).filter(Boolean).slice(0, 2).join("") || "T";
                        return (
                          <label key={teacher.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-700 hover:bg-blue-50">
                            <input type="checkbox" checked={checked} disabled={!canAssign || !assignmentsLoaded} onChange={() => setDraftAssignments((current) => ({ ...current, [classItem.id]: checked ? selectedIds.filter((id) => id !== teacher.id) : [...selectedIds, teacher.id] }))} />
                            <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-blue-50 text-[10px] font-bold text-blue-700">
                              {initials}
                              {photo && <SecureImage src={photo} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">{name}</span>
                              <span className="block truncate text-xs text-slate-500">{teacher.occupation || "Teacher"}</span>
                            </span>
                            {!teacher.active && <span className="text-xs text-slate-400">Inactive</span>}
                          </label>
                        );
                      })}
                      {!matchingTeachers.length && <p className="px-2 py-3 text-sm text-slate-500">{allTeachers.length ? "No teachers match your search." : "No teachers found in Registration Data."}</p>}
                      </div>
                    </div>}
                  </div>
                </div>
              );
            })}
                </div>
              </section>
              );
            })}
          </div>
        )}
        {!error && !success && !canAssign && <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">Academic write access is required to change class assignments.</p>}
      </section>
    )}
      {zoomedPhoto && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/70 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setZoomedPhoto(null); }}>
          <div className="relative max-h-[90vh] max-w-[90vw] overflow-hidden rounded-2xl bg-white p-2 shadow-2xl">
            <button type="button" onClick={() => setZoomedPhoto(null)} aria-label="Close photo" className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/95 text-slate-700 shadow-md hover:bg-white"><X size={19} /></button>
            <SecureImage src={zoomedPhoto.url} alt={zoomedPhoto.name} className="max-h-[86vh] max-w-[88vw] rounded-xl object-contain" />
            <p className="px-2 pb-1 pt-2 text-center text-sm font-semibold text-slate-800">{zoomedPhoto.name}</p>
          </div>
        </div>
      )}
    </>
  );
}
