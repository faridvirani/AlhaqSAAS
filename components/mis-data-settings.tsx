"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  Building2,
  Clock3,
  Globe2,
  GraduationCap,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import {
  defaultAdmissionAgeCriteria,
  defaultMisAttendanceSessions,
  defaultAdmissionBuildings,
  defaultAdmissionNationalities,
  defaultEducationBoards,
  defaultRecQualifications,
  defaultSecularQualifications,
  defaultSchoolClasses,
  MisDataSettings,
} from "@/lib/data";
import {
  saveMisDataSettings,
  subscribeAdmissionData,
} from "@/lib/realtime-data";
import {
  hasPortfolioWriteAccess,
  useCurrentPerson,
} from "@/lib/use-current-person";

const defaults: MisDataSettings = {
  buildings: defaultAdmissionBuildings,
  locations: [],
  nationalities: defaultAdmissionNationalities,
  schools: [],
  schoolClasses: defaultSchoolClasses,
  educationBoards: defaultEducationBoards,
  secularQualifications: defaultSecularQualifications,
  recQualifications: defaultRecQualifications,
  ageCriteria: defaultAdmissionAgeCriteria,
  attendanceSessions: defaultMisAttendanceSessions,
};

type ListSettingKey =
  | "nationalities"
  | "schools"
  | "schoolClasses"
  | "educationBoards"
  | "secularQualifications"
  | "recQualifications";

const listSettings: { key: ListSettingKey; title: string; description: string; placeholder: string }[] = [
  { key: "nationalities", title: "Nationalities", description: "Options for the student Nationality dropdown.", placeholder: "Nationality, e.g. Pakistani" },
  { key: "schools", title: "Schools / Institutes", description: "Options for the School / Institute dropdown.", placeholder: "School or institute name" },
  { key: "schoolClasses", title: "School Classes", description: "Options for the current class or grade dropdown.", placeholder: "Class or grade" },
  { key: "educationBoards", title: "Education Systems / Boards", description: "Options for the education system or board dropdown.", placeholder: "Education board or system" },
  { key: "secularQualifications", title: "Secular Qualifications", description: "Options for the Latest Secular Qualification dropdown.", placeholder: "Qualification, e.g. Bachelor" },
  { key: "recQualifications", title: "REC Qualifications", description: "Options for the REC Qualification dropdown in Registration Data.", placeholder: "REC qualification, e.g. HRE-I" },
];

export function MisDataSettingsPanel() {
  const { person } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "mis");
  const [settings, setSettings] = useState(defaults);
  const [building, setBuilding] = useState("");
  const [attendanceSessionName, setAttendanceSessionName] = useState("");
  const [attendanceSessionDuration, setAttendanceSessionDuration] = useState(1);
  const [countries, setCountries] = useState<string[]>(["Pakistan"]);
  const [cityCountry, setCityCountry] = useState("Pakistan");
  const [city, setCity] = useState("");
  const [listInputs, setListInputs] = useState<Record<ListSettingKey, string>>({
    nationalities: "",
    schools: "",
    schoolClasses: "",
    educationBoards: "",
    secularQualifications: "",
    recQualifications: "",
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const attendanceSessions = settings.attendanceSessions || defaultMisAttendanceSessions;
  const durationOptions = Array.from({ length: 16 }, (_, index) => (index + 1) * 0.5);

  useEffect(
    () => subscribeAdmissionData((value) => setSettings(value.settings)),
    [],
  );

  useEffect(() => {
    fetch("https://countriesnow.space/api/v0.1/countries")
      .then(
        (response) =>
          response.json() as Promise<{ data: { country: string }[] }>,
      )
      .then((result) =>
        setCountries(result.data.map((item) => item.country).sort()),
      )
      .catch(() =>
        setMessage("Online countries could not load. Please try again."),
      );
  }, []);

  async function persist(next: MisDataSettings) {
    setBusy(true);
    setMessage("");
    try {
      await saveMisDataSettings(next);
      setSettings(next);
      setMessage("Data settings saved.");
    } catch (reason) {
      setMessage(
        reason instanceof Error ? reason.message : "Unable to save settings.",
      );
    } finally {
      setBusy(false);
    }
  }

  function addBuilding(event: FormEvent) {
    event.preventDefault();
    const name = building.trim();
    if (
      !name ||
      settings.buildings.some(
        (item) => item.toLowerCase() === name.toLowerCase(),
      )
    )
      return;
    void persist({
      ...settings,
      buildings: [...settings.buildings, name].sort(),
    });
    setBuilding("");
  }

  function addCity(event: FormEvent) {
    event.preventDefault();
    const name = city.trim();
    if (!cityCountry || !name) return;
    const existing = settings.locations.find(
      (item) => item.country === cityCountry,
    );
    if (
      existing?.cities.some((item) => item.toLowerCase() === name.toLowerCase())
    )
      return;
    const locations = existing
      ? settings.locations.map((item) =>
          item.country === cityCountry
            ? { ...item, cities: [...item.cities, name].sort() }
            : item,
        )
      : [...settings.locations, { country: cityCountry, cities: [name] }].sort(
          (a, b) => a.country.localeCompare(b.country),
        );
    void persist({ ...settings, locations });
    setCity("");
  }

  function addListItem(event: FormEvent, key: ListSettingKey) {
    event.preventDefault();
    const name = listInputs[key].trim();
    if (!name || settings[key].some((item) => item.toLowerCase() === name.toLowerCase())) return;
    void persist({ ...settings, [key]: [...settings[key], name].sort() });
    setListInputs((current) => ({ ...current, [key]: "" }));
  }

  function addAttendanceSession(event: FormEvent) {
    event.preventDefault();
    const name = attendanceSessionName.trim();
    if (!name || attendanceSessions.some((item) => item.name.toLowerCase() === name.toLowerCase())) return;
    const nextId = String(Math.max(0, ...attendanceSessions.map((item) => Number(item.id) || 0)) + 1);
    void persist({ ...settings, attendanceSessions: [...attendanceSessions, { id: nextId, name, durationHours: attendanceSessionDuration }] });
    setAttendanceSessionName("");
    setAttendanceSessionDuration(1);
  }

  function updateAttendanceSession(index: number, updates: Partial<(typeof attendanceSessions)[number]>) {
    setSettings((current) => ({
      ...current,
      attendanceSessions: (current.attendanceSessions || defaultMisAttendanceSessions).map((item, itemIndex) => itemIndex === index ? { ...item, ...updates } : item),
    }));
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {message && (
        <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700 lg:col-span-2">
          {message}
        </p>
      )}
      {!canWrite && (
        <p className="rounded-xl border border-amber-100 bg-amber-50 p-3 text-sm text-amber-700 lg:col-span-2">
          Read-only access: only MIS users with write access can change the
          building list.
        </p>
      )}

      <section className="card p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Building2 size={18} className="text-primary" />
          <h2 className="font-bold">Building / Society List</h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          These names appear in the Admission address dropdown.
        </p>
        {canWrite && (
          <form onSubmit={addBuilding} className="mt-4 flex gap-2">
            <input
              value={building}
              onChange={(event) => setBuilding(event.target.value)}
              className="input"
              placeholder="Building or society name"
            />
            <button disabled={busy} className="btn-primary shrink-0">
              <Plus size={15} />
              Add
            </button>
          </form>
        )}
        <div className="mt-4 max-h-80 divide-y overflow-y-auto rounded-xl border">
          {settings.buildings.length ? (
            settings.buildings.map((name) => (
              <div
                key={name}
                className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm font-semibold"
              >
                <span>{name}</span>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() =>
                      void persist({
                        ...settings,
                        buildings: settings.buildings.filter(
                          (item) => item !== name,
                        ),
                      })
                    }
                    className="grid h-8 w-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50"
                    aria-label={`Delete ${name}`}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            ))
          ) : (
            <p className="p-4 text-sm text-slate-400">
              No buildings added yet.
            </p>
          )}
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <Globe2 size={18} className="text-primary" />
          <h2 className="font-bold">Countries &amp; Cities</h2>
        </div>
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-sm font-bold text-emerald-800">
            Loaded automatically online
          </p>
          <p className="mt-1 text-xs leading-5 text-emerald-700">
            Standard options come from the online directory. Add a city manually
            below only when it is missing.
          </p>
        </div>
        {canWrite && (
          <form
            onSubmit={addCity}
            className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
          >
            <select
              value={cityCountry}
              onChange={(event) => setCityCountry(event.target.value)}
              className="input"
            >
              <option value="">Select country</option>
              {countries.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
            <input
              value={city}
              onChange={(event) => setCity(event.target.value)}
              className="input"
              placeholder="Missing city name"
            />
            <button disabled={busy} className="btn-primary">
              <Plus size={15} />
              Add City
            </button>
          </form>
        )}
        <div className="mt-4 space-y-3">
          {settings.locations.length ? (
            settings.locations.map((location) => (
              <div key={location.country} className="rounded-xl border p-3">
                <h3 className="text-sm font-bold">{location.country}</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {location.cities.map((name) => (
                    <span key={name} className="chip">
                      {name}
                      {canWrite && (
                        <button
                          type="button"
                          onClick={() =>
                            void persist({
                              ...settings,
                              locations: settings.locations
                                .map((item) =>
                                  item.country === location.country
                                    ? {
                                        ...item,
                                        cities: item.cities.filter(
                                          (value) => value !== name,
                                        ),
                                      }
                                    : item,
                                )
                                .filter((item) => item.cities.length),
                            })
                          }
                          aria-label={`Delete ${name}`}
                        >
                          <Trash2 size={11} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <p className="text-sm text-slate-400">No custom cities added.</p>
          )}
        </div>
      </section>

      {listSettings.map((item) => (
        <section key={item.key} className="card p-4 sm:p-5">
          <div className="flex items-center gap-2">
            <GraduationCap size={18} className="text-primary" />
            <h2 className="font-bold">{item.title}</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">{item.description}</p>
          {canWrite && (
            <form onSubmit={(event) => addListItem(event, item.key)} className="mt-4 flex gap-2">
              <input
                value={listInputs[item.key]}
                onChange={(event) => setListInputs((current) => ({ ...current, [item.key]: event.target.value }))}
                className="input"
                placeholder={item.placeholder}
              />
              <button disabled={busy} className="btn-primary shrink-0">
                <Plus size={15} /> Add
              </button>
            </form>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {settings[item.key].length ? settings[item.key].map((name) => (
              <span key={name} className="chip">
                {name}
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => void persist({ ...settings, [item.key]: settings[item.key].filter((value) => value !== name) })}
                    aria-label={`Delete ${name}`}
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </span>
            )) : <p className="text-sm text-slate-400">No options added yet.</p>}
          </div>
        </section>
      ))}

      <section className="card p-4 sm:p-5 lg:col-span-2">
        <div className="flex items-center gap-2">
          <Clock3 size={18} className="text-primary" />
          <h2 className="font-bold">Attendance Subject Settings</h2>
        </div>
          <p className="mt-1 text-xs text-slate-500">Configure subject names and total durations. Durations use half-hour increments; choose one subject per class each day and record that day’s attendance.</p>
        {canWrite && <form onSubmit={addAttendanceSession} className="mt-4 grid gap-2 sm:grid-cols-[1fr_180px_auto]">
          <input value={attendanceSessionName} onChange={(event) => setAttendanceSessionName(event.target.value)} className="input" placeholder="Session name, e.g. Other" />
          <select value={attendanceSessionDuration} onChange={(event) => setAttendanceSessionDuration(Number(event.target.value))} className="input" aria-label="Session duration">
            {durationOptions.map((duration) => <option key={duration} value={duration}>{duration} {duration === 1 ? "hour" : "hours"}</option>)}
          </select>
          <button disabled={busy || !attendanceSessionName.trim()} className="btn-primary"><Plus size={15} /> Add Session</button>
        </form>}
        <div className="mt-4 space-y-2">
          {attendanceSessions.map((item, index) => <div key={item.id} className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_180px_auto] sm:items-center">
            <input value={item.name} onChange={(event) => updateAttendanceSession(index, { name: event.target.value })} disabled={!canWrite} className="input" aria-label={`${item.name} session name`} />
            <select value={item.durationHours} onChange={(event) => updateAttendanceSession(index, { durationHours: Number(event.target.value) })} disabled={!canWrite} className="input" aria-label={`${item.name} duration`}>
              {durationOptions.map((duration) => <option key={duration} value={duration}>{duration} {duration === 1 ? "hour" : "hours"}</option>)}
            </select>
            {canWrite && <button type="button" disabled={busy || attendanceSessions.length === 1} onClick={() => void persist({ ...settings, attendanceSessions: attendanceSessions.filter((session) => session.id !== item.id) })} className="btn-secondary !px-3 !py-2 text-rose-600 disabled:opacity-40" aria-label={`Delete ${item.name} session`}><Trash2 size={15} /> Remove</button>}
          </div>)}
        </div>
        {canWrite && <div className="mt-4 flex justify-end"><button type="button" disabled={busy || attendanceSessions.some((session) => !session.name.trim())} onClick={() => void persist({ ...settings, attendanceSessions })} className="btn-primary"><Save size={15} /> Save Session Settings</button></div>}
      </section>

      <section className="card p-4 sm:p-5 lg:col-span-2">
        <div className="flex items-center gap-2">
          <GraduationCap size={18} className="text-primary" />
          <h2 className="font-bold">Student Class Age Criteria</h2>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Admission suggests a class from the student&apos;s age. The class can
          still be changed manually.
        </p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {settings.ageCriteria.map((criterion, index) => (
            <label
              key={criterion.className}
              className="flex items-center justify-between gap-3 rounded-xl border p-3"
            >
              <span className="text-sm font-semibold">
                {criterion.className}
              </span>
              <span className="flex items-center gap-2 text-xs text-slate-500">
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={criterion.age}
                  disabled={!canWrite}
                  onChange={(event) =>
                    setSettings((current) => ({
                      ...current,
                      ageCriteria: current.ageCriteria.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, age: Number(event.target.value) }
                          : item,
                      ),
                    }))
                  }
                  className="input h-9 w-20 text-center"
                />
                years
              </span>
            </label>
          ))}
        </div>
        {canWrite && (
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              disabled={busy}
              onClick={() => void persist(settings)}
              className="btn-primary"
            >
              <Save size={15} />
              Save Age Criteria
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
