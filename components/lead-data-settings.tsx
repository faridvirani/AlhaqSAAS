"use client";

import { FormEvent, useEffect, useState } from "react";
import { GraduationCap, Layers3, Plus, Trash2 } from "lucide-react";
import { defaultLeadDataSettings } from "@/lib/data";
import { defaultAcademicClassSections } from "@/lib/data";
import type { LeadDataSettings } from "@/lib/data";
import curriculumData from "@/lib/curriculum-data.json";
import {
  saveAcademicClassSections,
  saveLeadDataSettings,
  subscribeAcademicClassSections,
  subscribeLeadDataSettings,
} from "@/lib/realtime-data";

const sections: {
  key: keyof LeadDataSettings;
  title: string;
  description: string;
  placeholder: string;
  Icon: typeof GraduationCap;
}[] = [
  {
    key: "recClasses",
    title: "REC Class",
    description: "REC class values saved for future reference.",
    placeholder: "Add an REC class",
    Icon: GraduationCap,
  },
  {
    key: "schoolClasses",
    title: "School Classes",
    description: "School class values saved for future reference.",
    placeholder: "Add a school class",
    Icon: GraduationCap,
  },
  {
    key: "recQualifications",
    title: "REC Qualifications",
    description: "REC qualification values saved for future reference.",
    placeholder: "Add an REC qualification",
    Icon: GraduationCap,
  },
  {
    key: "secularQualifications",
    title: "Secular Qualifications",
    description: "Secular qualification values saved for future reference.",
    placeholder: "Add a secular qualification",
    Icon: GraduationCap,
  },
  {
    key: "studentClassAgeCriteria",
    title: "Student Class Age Criteria",
    description: "Save criteria as text, for example: 1 — ages 6–7.",
    placeholder: "Class and age criteria",
    Icon: GraduationCap,
  },
  {
    key: "portfolio",
    title: "Portfolio",
    description: "Portfolio values saved for future reference.",
    placeholder: "Add a portfolio value",
    Icon: Layers3,
  },
];

export function LeadDataSettingsPanel() {
  const [settings, setSettings] = useState(defaultLeadDataSettings);
  const [inputs, setInputs] = useState<Record<keyof LeadDataSettings, string>>({
    recClasses: "",
    schoolClasses: "",
    recQualifications: "",
    secularQualifications: "",
    studentClassAgeCriteria: "",
    portfolio: "",
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [classSections, setClassSections] = useState(defaultAcademicClassSections);
  const [draftClassSections, setDraftClassSections] = useState(defaultAcademicClassSections);
  const [newSectionName, setNewSectionName] = useState("");

  useEffect(
    () =>
      subscribeLeadDataSettings(
        setSettings,
        (error) => setMessage(`Could not load Lead data settings: ${error}`),
      ),
    [],
  );

  useEffect(
    () => subscribeAcademicClassSections((items) => {
      setClassSections(items);
      setDraftClassSections(items);
    }, (error) => setMessage(`Could not load class sections: ${error}`)),
    [],
  );

  async function persist(next: LeadDataSettings) {
    setBusy(true);
    setMessage("");
    try {
      await saveLeadDataSettings(next);
      setSettings(next);
      setMessage("Lead data settings saved.");
    } catch (reason) {
      setMessage(
        reason instanceof Error ? reason.message : "Unable to save settings.",
      );
    } finally {
      setBusy(false);
    }
  }

  function addItem(event: FormEvent, key: keyof LeadDataSettings) {
    event.preventDefault();
    const value = inputs[key].trim();
    if (!value || settings[key].some((item) => item.toLowerCase() === value.toLowerCase())) return;
    void persist({ ...settings, [key]: [...settings[key], value] });
    setInputs((current) => ({ ...current, [key]: "" }));
  }

  function addClassSection(event: FormEvent) {
    event.preventDefault();
    const name = newSectionName.trim();
    if (!name || draftClassSections.some((section) => section.name.toLowerCase() === name.toLowerCase())) return;
    const id = `section-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${Date.now()}`;
    setDraftClassSections((current) => [...current, { id, name, classIds: [] }]);
    setNewSectionName("");
  }

  function toggleSectionClass(sectionId: string, classId: string) {
    const currentSection = draftClassSections.find((section) => section.id === sectionId);
    const isSelected = currentSection?.classIds.includes(classId) || false;
    setDraftClassSections((current) => current.map((section) => {
      if (section.id === sectionId) {
        return { ...section, classIds: isSelected ? section.classIds.filter((id) => id !== classId) : [...section.classIds, classId] };
      }
      return isSelected ? section : { ...section, classIds: section.classIds.filter((id) => id !== classId) };
    }));
  }

  async function saveClassSections() {
    setBusy(true);
    setMessage("");
    try {
      await saveAcademicClassSections(draftClassSections);
      setClassSections(draftClassSections);
      setMessage("Section-wise classes saved.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Unable to save class sections.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-4 flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
        <Layers3 size={18} className="mt-0.5 shrink-0" />
        <p>
          These values are stored separately for now. They do not change existing
          forms, student records, or dropdowns.
        </p>
      </div>
      {message && (
        <p role="status" className="mb-4 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700">
          {message}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {sections.map(({ key, title, description, placeholder, Icon }) => (
          <section key={key} className="card p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Icon size={18} className="text-primary" />
              <h2 className="font-bold">{title}</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">{description}</p>
            <form onSubmit={(event) => addItem(event, key)} className="mt-4 flex gap-2">
              <input
                value={inputs[key]}
                onChange={(event) => setInputs((current) => ({ ...current, [key]: event.target.value }))}
                className="input"
                placeholder={placeholder}
                aria-label={placeholder}
              />
              <button disabled={busy} className="btn-primary shrink-0">
                <Plus size={15} /> Add
              </button>
            </form>
            <div className="mt-4 divide-y overflow-hidden rounded-xl border">
              {settings[key].length ? (
                settings[key].map((value) => (
                  <div key={value} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                    <span>{value}</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void persist({ ...settings, [key]: settings[key].filter((item) => item !== value) })}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                      aria-label={`Delete ${value}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))
              ) : (
                <p className="px-3 py-4 text-sm text-slate-400">No values added yet.</p>
              )}
            </div>
          </section>
        ))}
      </div>
      <section className="card mt-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2"><Layers3 size={18} className="text-primary" /><h2 className="font-bold">Section-wise Classes</h2></div>
            <p className="mt-1 text-xs text-slate-500">Create school sections and choose which classes belong to each one. A class can belong to one section.</p>
          </div>
          <button type="button" disabled={busy || JSON.stringify(classSections) === JSON.stringify(draftClassSections)} onClick={() => void saveClassSections()} className="btn-primary shrink-0 disabled:opacity-50">Save Sections</button>
        </div>
        <form onSubmit={addClassSection} className="mt-4 flex gap-2">
          <input className="input" value={newSectionName} onChange={(event) => setNewSectionName(event.target.value)} placeholder="New section name" aria-label="New section name" />
          <button disabled={busy || !newSectionName.trim() || draftClassSections.some((section) => section.name.toLowerCase() === newSectionName.trim().toLowerCase())} className="btn-secondary shrink-0 disabled:opacity-50"><Plus size={15} /> Add section</button>
        </form>
        <div className="mt-4 grid gap-3 xl:grid-cols-2">
          {draftClassSections.map((section) => (
            <article key={section.id} className="rounded-xl border border-slate-200 p-3 sm:p-4">
              <div className="flex items-center gap-2">
                <input className="input h-9 min-w-0 flex-1 font-semibold" value={section.name} onChange={(event) => setDraftClassSections((current) => current.map((item) => item.id === section.id ? { ...item, name: event.target.value } : item))} aria-label={`${section.name} section name`} />
                <button type="button" disabled={busy} onClick={() => setDraftClassSections((current) => current.filter((item) => item.id !== section.id))} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50" aria-label={`Remove ${section.name} section`}><Trash2 size={15} /></button>
              </div>
              <div className="mt-3 grid gap-1 sm:grid-cols-2">
                {curriculumData.classes.map((classItem) => {
                  const selected = section.classIds.includes(classItem.id);
                  const assignedTo = draftClassSections.find((item) => item.id !== section.id && item.classIds.includes(classItem.id));
                  return (
                    <label key={classItem.id} className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${selected ? "bg-emerald-50 text-emerald-800" : "text-slate-600 hover:bg-slate-50"}`}>
                      <input type="checkbox" checked={selected} onChange={() => toggleSectionClass(section.id, classItem.id)} />
                      <span>{classItem.sheetName}</span>
                      {assignedTo && <span className="ml-auto truncate text-[10px] text-slate-400">{assignedTo.name}</span>}
                    </label>
                  );
                })}
              </div>
            </article>
          ))}
          {!draftClassSections.length && <p className="rounded-lg border border-dashed p-4 text-sm text-slate-500">No sections created yet.</p>}
        </div>
      </section>
    </div>
  );
}
