"use client";
import { ClipboardCheck, Download, Eye, Pencil, Plus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  ClassroomObservation,
  ClassroomObservationIndicator,
  ClassroomRating,
  CurriculumProgress,
  HrRecord,
} from "@/lib/data";
import {
  deleteClassroomObservation,
  saveClassroomObservation,
  subscribeClassroomObservations,
  subscribeCurriculumProgress,
  subscribeStaffDirectory,
  updateClassroomObservation,
} from "@/lib/realtime-data";
import { hasAcademicWriteAccess, useCurrentPerson } from "@/lib/use-current-person";
import { downloadCsv } from "@/lib/csv-download";
import { printClassroomObservationReport } from "@/lib/observation-report";
import { Badge, Empty } from "./ui";
type CurriculumRow = { row: number; group: string; topic: string };
type CurriculumClass = { id: string; sheetName: string; rows: CurriculumRow[] };
const sections = [
  [
    "Lesson Planning",
    [
      "The teacher has a written plan with clear objectives, activities, assessments, and instructions.",
      "Lesson objectives are SMART: specific, measurable, achievable, relevant, and time specific.",
      "Pedagogical approaches, strategies, and learning activities are relevant, suitable, and intellectually stimulating.",
      "The overall plan is coherent, aligned with the thematic narrative, and builds ideas throughout the lesson.",
    ],
  ],
  [
    "Instruction and Assessment Strategies",
    [
      "The teacher clearly articulates lesson objectives and relates activities to them.",
      "Activities are engaging, effectively debriefed, and have smooth transitions.",
      "The teacher uses varied formative assessment methods, including questioning, scaffolding, feedback, observation, and student work.",
    ],
  ],
  [
    "Content Knowledge",
    [
      "The teacher has a strong command of authentic and well-researched content.",
      "Content knowledge is relevant and appropriate for the learners' age and context.",
      "The teacher explains content logically using suitable examples.",
      "The teacher connects the lesson to other knowledge areas or students' daily lives.",
    ],
  ],
  [
    "Students Learning and Collaboration",
    [
      "Students interact with diverse ideas respectfully and take responsibility for learning.",
      "Students engage meaningfully in inquiry by asking questions, challenging ideas, discussing the subject, and relating learning to life.",
      "Students share learning confidently in different ways and participate voluntarily.",
    ],
  ],
  [
    "Classroom Culture and Management",
    [
      "Classroom norms such as respectful talk, active listening, and turn-taking are clear and communicated.",
      "Resources and space are available, accessible, arranged properly, and used effectively.",
      "The teacher meets individual learning needs and addresses issues through an inclusive approach.",
      "The teacher builds rapport through positive language, respect, fairness, and equity.",
      "The teacher acknowledges positive behaviour.",
      "The teacher redirects misbehaviour by focusing on the expected behaviour.",
    ],
  ],
] as const;
const indicators = () =>
  sections.flatMap(([section, items]) =>
    items.map((name) => ({ section, name, rating: "" as ClassroomRating })),
  );
const today = () => new Date().toLocaleDateString("en-CA");
const blank = () => ({
  date: today(),
  teacherName: "",
  recName: "AL-HAQ REC",
  className: "",
  theme: "",
  topic: "",
  duration: "",
  strengths: "",
  areasForImprovement: "",
  agreedAction: "",
  observerName: "",
});
const rates: [ClassroomRating, string][] = [
  ["", "Select rating"],
  ["4", "4 - Exemplary"],
  ["3", "3 - Proficient"],
  ["2", "2 - Developing"],
  ["1", "1 - Emerging"],
];
const durations = [
  "15 min", "30 min", "45 min", "1 hour", "1 hour 15 min", "1 hour 30 min", "1 hour 45 min",
  "2 hour", "2 hour 15 min", "2 hour 30 min", "2 hour 45 min", "3 hour", "3 hour 15 min",
  "3 hour 30 min", "3 hour 45 min",
];
export function ClassroomObservations({
  classes,
}: {
  classes: CurriculumClass[];
}) {
  const { person, loading: accessLoading } = useCurrentPerson(),
    canWrite = hasAcademicWriteAccess(person);
  const [view, setView] = useState<"list" | "form">("list"),
    [records, setRecords] = useState<ClassroomObservation[]>([]),
    [selected, setSelected] = useState<ClassroomObservation | null>(null),
    [editingId, setEditingId] = useState<string | null>(null),
    [form, setForm] = useState(blank),
    [classId, setClassId] = useState(classes[0]?.id || ""),
    [manualTheme, setManualTheme] = useState(false),
    [manualTopic, setManualTopic] = useState(false),
    [updates, setUpdates] = useState<Record<string, CurriculumProgress>>({}),
    [hrRecords, setHrRecords] = useState<HrRecord[]>([]),
    [ratings, setRatings] =
      useState<ClassroomObservationIndicator[]>(indicators),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  function downloadObservations() {
    downloadCsv(
      `REC-Classroom-Observations-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        "Date", "REC", "Teacher", "Class", "Theme", "Topic", "Duration",
        "Observer", "Strengths", "Areas for Improvement", "Agreed Action", "Indicators",
      ],
      records.map((record) => [
        record.date,
        record.recName,
        record.teacherName,
        record.className,
        record.theme,
        record.topic,
        record.duration,
        record.observerName,
        record.strengths,
        record.areasForImprovement,
        record.agreedAction,
        record.indicators
          .map((indicator) => `${indicator.section} / ${indicator.name}: ${indicator.rating}`)
          .join(" | "),
      ]),
    );
  }
  function downloadObservation(record: ClassroomObservation) {
    try {
      setError("");
      printClassroomObservationReport(record);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to create the PDF report.");
    }
  }
  useEffect(
    () =>
      subscribeClassroomObservations(
        (items) => {
          setRecords(items);
          setLoading(false);
        },
        (message) => {
          setError(message);
          setLoading(false);
        },
      ),
    [],
  );
  useEffect(() => subscribeStaffDirectory(setHrRecords, setError), []);
  const teachers = useMemo(
    () =>
      hrRecords
        .filter((record) =>
          record.category
            ?.split(",")
            .map((category) => category.trim().toLowerCase())
            .some((category) => ["teacher", "management"].includes(category)),
        )
        .map((record) => ({
          id: record.id,
          name: [record.firstName, record.surname].filter(Boolean).join(" "),
        }))
        .filter((teacher) => teacher.name)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [hrRecords],
  );
  useEffect(
    () =>
      subscribeCurriculumProgress(
        (items) =>
          setUpdates(
            Object.fromEntries(
              items.map((item) => [`${item.classId}:${item.row}`, item]),
            ),
          ),
        setError,
      ),
    [],
  );
  const selectedClass = classes.find((item) => item.id === classId);
  const curriculumRows = useMemo(() => {
    if (!selectedClass) return [];
    const base = selectedClass.rows
      .filter(
        (row) =>
          row.topic && !updates[`${selectedClass.id}:${row.row}`]?.deleted,
      )
      .map((row) => {
        const update = updates[`${selectedClass.id}:${row.row}`];
        return {
          theme: update?.theme || row.group,
          topic: update?.topic || row.topic,
        };
      });
    const added = Object.values(updates)
      .filter(
        (item) =>
          item.classId === selectedClass.id &&
          item.topic &&
          !item.deleted &&
          !selectedClass.rows.some((row) => row.row === item.row),
      )
      .map((item) => ({ theme: item.theme, topic: item.topic }));
    return [...base, ...added];
  }, [selectedClass, updates]);
  const themes = useMemo(
    () =>
      Array.from(
        new Set(curriculumRows.map((row) => row.theme).filter(Boolean)),
      ).sort(),
    [curriculumRows],
  );
  const topics = useMemo(
    () =>
      Array.from(
        new Set(
          curriculumRows
            .filter((row) => row.theme === form.theme)
            .map((row) => row.topic)
            .filter(Boolean),
        ),
      ),
    [curriculumRows, form.theme],
  );
  const field = (key: keyof ReturnType<typeof blank>, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError("");
    setSuccess("");
  };
  const reset = () => {
    setForm(blank());
    setEditingId(null);
    setClassId(classes[0]?.id || "");
    setManualTheme(false);
    setManualTopic(false);
    setRatings(indicators());
  };
  const openEdit = (record: ClassroomObservation) => {
    setEditingId(record.id);
    setForm({ date: record.date, teacherName: record.teacherName, recName: record.recName, className: record.className, theme: record.theme, topic: record.topic, duration: record.duration, strengths: record.strengths, areasForImprovement: record.areasForImprovement, agreedAction: record.agreedAction, observerName: record.observerName });
    setClassId(classes.find((item) => item.sheetName === record.className)?.id || "");
    setRatings(record.indicators);
    setManualTheme(false);
    setManualTopic(false);
    setView("form");
    setSelected(null);
    setError("");
  };
  async function remove(record: ClassroomObservation) {
    if (!canWrite || !window.confirm("Delete this classroom observation?")) return;
    try { setError(""); await deleteClassroomObservation(record.id); if (selected?.id === record.id) setSelected(null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to delete observation."); }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!canWrite) return;
    if (
      !form.date ||
      !form.teacherName.trim() ||
      !selectedClass ||
      !form.theme.trim() ||
      !form.topic.trim() ||
      !form.duration.trim() ||
      !form.observerName.trim()
    ) {
      setError(
        "Date, teacher, class, theme, topic, duration, and observer name are required.",
      );
      return;
    }
    if (ratings.some((item) => !item.rating)) {
      setError("Please select a rating for every indicator.");
      return;
    }
    try {
      setSaving(true);
      setError("");
      const data = {
        ...form,
        className: selectedClass.sheetName,
        teacherName: form.teacherName.trim(),
        recName: form.recName.trim() || "AL-HAQ REC",
        theme: form.theme.trim(),
        topic: form.topic.trim(),
        duration: form.duration.trim(),
        strengths: form.strengths.trim(),
        areasForImprovement: form.areasForImprovement.trim(),
        agreedAction: form.agreedAction.trim(),
        observerName: form.observerName.trim(),
        indicators: ratings,
      };
      if (editingId) await updateClassroomObservation(editingId, data);
      else await saveClassroomObservation(data);
      reset();
      setSuccess(editingId ? "Classroom observation updated successfully." : "Classroom observation saved successfully.");
      setView("list");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Unable to save classroom observation.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setView("list")}
          className={view === "list" ? "btn-primary" : "btn-secondary"}
        >
          Observation List
        </button>
        {!accessLoading && canWrite && (
          <button
            type="button"
            onClick={() => {
              reset();
              setView("form");
              setSuccess("");
            }}
            className={view === "form" ? "btn-primary" : "btn-secondary"}
          >
            <Plus size={16} />
            New Classroom Observation
          </button>
        )}
        {view === "list" && (
          <button
            type="button"
            onClick={downloadObservations}
            disabled={loading || records.length === 0}
            className="btn-secondary disabled:opacity-50"
          >
            <Download size={16} />
            Download Observations
          </button>
        )}
      </div>
      {!accessLoading && !canWrite && (
        <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700">
          Academic access is required to create classroom observations.
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {success && (
        <p className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-700">
          {success}
        </p>
      )}
      {view === "list" ? (
        <section className="card overflow-hidden">
          <div className="border-b px-4 py-3">
            <h2 className="font-bold">Classroom Observation List</h2>
            <p className="text-xs text-slate-500">
              Classroom observations using the 1–4 rating scale
            </p>
          </div>
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">
              Loading observations...
            </p>
          ) : records.length === 0 ? (
            <Empty text="No classroom observations have been saved yet." />
          ) : (
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Teacher</th>
                    <th className="px-4 py-3">Class</th>
                    <th className="px-4 py-3">Theme & Topic</th>
                    <th className="px-4 py-3">Observer</th>
                    <th className="px-4 py-3">Average</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {records.map((record) => {
                    const average = (
                      record.indicators.reduce(
                        (total, item) => total + Number(item.rating),
                        0,
                      ) / record.indicators.length
                    ).toFixed(1);
                    return (
                      <tr key={record.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">{record.date}</td>
                        <td className="px-4 py-3 font-semibold">
                          {record.teacherName}
                        </td>
                        <td className="px-4 py-3">{record.className}</td>
                        <td className="px-4 py-3">
                          {record.theme} · {record.topic}
                        </td>
                        <td className="px-4 py-3">{record.observerName}</td>
                        <td className="px-4 py-3">
                          <Badge tone="blue">{average}/4</Badge>
                        </td>
                        <td className="px-4 py-3"><div className="flex gap-1"><button type="button" onClick={() => setSelected(record)} className="btn-secondary !px-3" aria-label="View observation" title="View observation"><Eye size={15} /></button><button type="button" onClick={() => downloadObservation(record)} className="btn-secondary !px-3" aria-label="Download observation PDF" title="Download observation PDF"><Download size={15} /></button>{canWrite&&<><button type="button" onClick={() => openEdit(record)} className="btn-secondary !px-3" aria-label="Edit observation" title="Edit observation"><Pencil size={15} /></button><button type="button" onClick={() => void remove(record)} className="btn-secondary !px-3 text-rose-600" aria-label="Delete observation" title="Delete observation"><Trash2 size={15} /></button></>}</div></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {!loading && records.length > 0 && (
            <div className="divide-y sm:hidden">
              {records.map((record) => {
                const average = (
                  record.indicators.reduce(
                    (total, item) => total + Number(item.rating),
                    0,
                  ) / record.indicators.length
                ).toFixed(1);
                return (
                  <article key={`mobile-${record.id}`} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words font-semibold text-slate-900">
                          {record.teacherName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {record.date} · Class {record.className}
                        </p>
                      </div>
                      <p className="max-w-[45%] break-words text-right text-xs font-medium text-slate-700">
                        {record.observerName}
                      </p>
                    </div>
                    <p className="break-words text-sm text-slate-700">
                      {record.theme} · {record.topic}
                    </p>
                    <div>
                      <span className="mr-2 text-xs text-slate-500">Average</span>
                      <Badge tone="blue">{average}/4</Badge>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => setSelected(record)} className="btn-secondary !px-3" aria-label="View observation" title="View observation"><Eye size={15} /></button>
                      <button type="button" onClick={() => downloadObservation(record)} className="btn-secondary !px-3" aria-label="Download observation PDF" title="Download observation PDF"><Download size={15} /></button>
                      {canWrite && <>
                        <button type="button" onClick={() => openEdit(record)} className="btn-secondary !px-3" aria-label="Edit observation" title="Edit observation"><Pencil size={15} /></button>
                        <button type="button" onClick={() => void remove(record)} className="btn-secondary !px-3 text-rose-600" aria-label="Delete observation" title="Delete observation"><Trash2 size={15} /></button>
                      </>}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <section className="card p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <ClipboardCheck size={20} className="text-primary" />
              <div>
                <h2 className="font-bold">Classroom Observation Form</h2>
                <p className="text-xs text-slate-500">
                  4 Exemplary · 3 Proficient · 2 Developing · 1 Emerging
                </p>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              <label>
                <span className="label">Teacher Name *</span>
                <select
                  className="input"
                  value={form.teacherName}
                  onChange={(e) => field("teacherName", e.target.value)}
                >
                  <option value="">Select teacher</option>
                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.name}>
                      {teacher.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">REC</span>
                <input
                  className="input"
                  value={form.recName}
                  onChange={(e) => field("recName", e.target.value)}
                />
              </label>
              <label>
                <span className="label">Class *</span>
                <select
                  className="input"
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    field("theme", "");
                    field("topic", "");
                    setManualTheme(false);
                    setManualTopic(false);
                  }}
                >
                  <option value="">Select class</option>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.sheetName}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="label">Theme *</span>
                {manualTheme ? (
                  <span className="flex gap-2">
                    <input
                      autoFocus
                      className="input"
                      value={form.theme}
                      onChange={(e) => field("theme", e.target.value)}
                      placeholder="Enter theme manually"
                    />
                    <button
                      type="button"
                      className="btn-secondary !px-3"
                      onClick={() => {
                        setManualTheme(false);
                        setManualTopic(false);
                        field("theme", "");
                        field("topic", "");
                      }}
                    >
                      <X size={16} />
                    </button>
                  </span>
                ) : (
                  <select
                    className="input"
                    value={form.theme}
                    disabled={!classId}
                    onChange={(e) => {
                      if (e.target.value === "__manual__") {
                        setManualTheme(true);
                        setManualTopic(true);
                        field("theme", "");
                        field("topic", "");
                      } else {
                        field("theme", e.target.value);
                        field("topic", "");
                        setManualTopic(false);
                      }
                    }}
                  >
                    <option value="">Select theme</option>
                    {themes.map((theme) => (
                      <option key={theme} value={theme}>
                        {theme}
                      </option>
                    ))}
                    <option value="__manual__">+ Enter theme manually</option>
                  </select>
                )}
              </label>
              <label>
                <span className="label">Topic *</span>
                {manualTopic ? (
                  <span className="flex gap-2">
                    <input
                      autoFocus
                      className="input"
                      value={form.topic}
                      onChange={(e) => field("topic", e.target.value)}
                      placeholder="Enter topic manually"
                    />
                    {!manualTheme && (
                      <button
                        type="button"
                        className="btn-secondary !px-3"
                        onClick={() => {
                          setManualTopic(false);
                          field("topic", "");
                        }}
                      >
                        <X size={16} />
                      </button>
                    )}
                  </span>
                ) : (
                  <select
                    className="input"
                    value={form.topic}
                    disabled={!form.theme}
                    onChange={(e) => {
                      if (e.target.value === "__manual__") {
                        setManualTopic(true);
                        field("topic", "");
                      } else field("topic", e.target.value);
                    }}
                  >
                    <option value="">Select topic</option>
                    {topics.map((topic) => (
                      <option key={topic} value={topic}>
                        {topic}
                      </option>
                    ))}
                    <option value="__manual__">+ Enter topic manually</option>
                  </select>
                )}
              </label>
              <label>
                <span className="label">Date *</span>
                <input
                  type="date"
                  className="input"
                  value={form.date}
                  onChange={(e) => field("date", e.target.value)}
                />
              </label>
              <label>
                <span className="label">Duration hours *</span>
              <select
                required
                className="input"
                value={form.duration}
                onChange={(e) => field("duration", e.target.value)}
              >
                <option value="">Select duration</option>
                {durations.map((duration) => <option key={duration} value={duration}>{duration}</option>)}
              </select>
              </label>
            </div>
          </section>
          <section className="card overflow-hidden">
            <div className="border-b px-4 py-3">
              <h2 className="font-bold">Observation Indicators</h2>
            </div>
            {sections.map(([section]) => (
              <div key={section} className="border-b last:border-b-0">
                <h3 className="bg-slate-50 px-4 py-2 text-sm font-bold text-slate-700">
                  {section}
                </h3>
                {ratings.map(
                  (item, index) =>
                    item.section === section && (
                      <div
                        key={item.name}
                        className="grid gap-2 border-t px-4 py-3 md:grid-cols-[1fr_220px] md:items-center"
                      >
                        <p className="text-sm">{item.name}</p>
                        <select
                          required
                          className="input"
                          value={item.rating}
                          onChange={(e) =>
                            setRatings((current) =>
                              current.map((indicator, itemIndex) =>
                                itemIndex === index
                                  ? {
                                      ...indicator,
                                      rating: e.target.value as ClassroomRating,
                                    }
                                  : indicator,
                              ),
                            )
                          }
                        >
                          {rates.map(([value, label]) => (
                            <option key={value || "empty"} value={value}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ),
                )}
              </div>
            ))}
          </section>
          <section className="card space-y-4 p-4 sm:p-5">
            <label>
              <span className="label">Strengths</span>
              <textarea
                className="input min-h-24"
                value={form.strengths}
                onChange={(e) => field("strengths", e.target.value)}
              />
            </label>
            <label>
              <span className="label">Areas for Improvement</span>
              <textarea
                className="input min-h-24"
                value={form.areasForImprovement}
                onChange={(e) => field("areasForImprovement", e.target.value)}
              />
            </label>
            <div className="grid gap-3 md:grid-cols-2">
              <label>
                <span className="label">Agreed Action</span>
                <input
                  className="input"
                  value={form.agreedAction}
                  onChange={(e) => field("agreedAction", e.target.value)}
                />
              </label>
              <label>
                <span className="label">Observer Name *</span>
                <input
                  className="input"
                  value={form.observerName}
                  onChange={(e) => field("observerName", e.target.value)}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setView("list")}
              >
                Cancel
              </button>
              <button
                disabled={saving}
                className="btn-primary disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Observation"}
              </button>
            </div>
          </section>
        </form>
      )}
      {selected && canWrite && <div className="fixed bottom-6 right-6 z-[90] flex gap-2 rounded-xl bg-white p-2 shadow-xl"><button type="button" onClick={() => openEdit(selected)} className="btn-secondary"><Pencil size={15}/> Edit</button><button type="button" onClick={() => void remove(selected)} className="btn-secondary text-rose-600"><Trash2 size={15}/> Delete</button></div>}
      {selected && (
        <div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/50 p-4">
          <article className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <header className="sticky top-0 flex justify-between border-b bg-white p-4">
              <div>
                <h2 className="font-bold">Classroom Observation</h2>
                <p className="text-xs text-slate-500">
                  {selected.date} · {selected.className} ·{" "}
                  {selected.teacherName}
                </p>
              </div>
              <button type="button" onClick={() => setSelected(null)}>
                <X size={18} />
              </button>
            </header>
            <div className="space-y-4 p-4">
              <p className="text-sm">
                <b>Theme:</b> {selected.theme} · <b>Topic:</b> {selected.topic}{" "}
                · <b>Duration:</b> {selected.duration}
              </p>
              {sections.map(([section]) => (
                <div key={section}>
                  <h3 className="mb-2 text-sm font-bold">{section}</h3>
                  <div className="overflow-hidden rounded-xl border">
                    {selected.indicators
                      .filter((item) => item.section === section)
                      .map((item) => (
                        <div
                          key={item.name}
                          className="grid grid-cols-[1fr_auto] gap-3 border-b p-3 text-sm last:border-b-0"
                        >
                          <span>{item.name}</span>
                          <Badge
                            tone={
                              item.rating === "4"
                                ? "green"
                                : item.rating === "1"
                                  ? "rose"
                                  : item.rating === "2"
                                    ? "amber"
                                    : "blue"
                            }
                          >
                            {item.rating}/4
                          </Badge>
                        </div>
                      ))}
                  </div>
                </div>
              ))}
              {[
                ["Strengths", selected.strengths],
                ["Areas for Improvement", selected.areasForImprovement],
                ["Agreed Action", selected.agreedAction],
              ].map(
                ([label, value]) =>
                  value && (
                    <div key={label}>
                      <h3 className="text-sm font-bold">{label}</h3>
                      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                        {value}
                      </p>
                    </div>
                  ),
              )}
            </div>
          </article>
        </div>
      )}
    </div>
  );
}
