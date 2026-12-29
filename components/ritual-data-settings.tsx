"use client";

import { FormEvent, useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { RitualDataSettings } from "@/lib/data";
import { saveRitualDataSettings, subscribeRitualDataSettings } from "@/lib/realtime-data";
import { hasPortfolioWriteAccess, useCurrentPerson } from "@/lib/use-current-person";

export function RitualDataSettingsPanel() {
  const { person } = useCurrentPerson();
  const canWrite = hasPortfolioWriteAccess(person, "ritual");
  const [settings, setSettings] = useState<RitualDataSettings>({ turnOptions: [], singleEntryTurnOptions: [] });
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => subscribeRitualDataSettings(setSettings, setMessage), []);

  async function persist(next: RitualDataSettings) {
    setBusy(true);
    setMessage("");
    try {
      await saveRitualDataSettings(next);
      setSettings(next);
      setMessage("Ritual settings saved.");
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : "Unable to save Ritual settings.");
    } finally {
      setBusy(false);
    }
  }

  function addTurnOption(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextValue = value.trim();
    if (!canWrite || !nextValue || settings.turnOptions.some((item) => item.toLowerCase() === nextValue.toLowerCase())) return;
    void persist({ ...settings, turnOptions: [...settings.turnOptions, nextValue] });
    setValue("");
  }

  return (
    <section className="card p-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Turn dropdown options</h2>
        <p className="mt-1 text-sm text-slate-500">Add the turn values that should be available on each Ritual Proceeding form.</p>
      </div>
      {!canWrite && <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Read-only access: Ritual write access is required to change these options.</p>}
      {message && <p role="status" className="mt-4 rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700">{message}</p>}
      {canWrite && <form onSubmit={addTurnOption} className="mt-5 flex gap-2"><input value={value} onChange={(event) => setValue(event.target.value)} className="input" placeholder="Add a turn option" aria-label="New turn option" /><button disabled={busy || !value.trim()} className="btn-primary shrink-0"><Plus size={15} /> Add</button></form>}
      <div className="mt-5 divide-y overflow-hidden rounded-xl border">
        {settings.turnOptions.map((item) => {
          const limitedToOne = settings.singleEntryTurnOptions.includes(item);
          return <div key={item} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-slate-800">
            <span>{item}</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-label={`Allow only one entry for ${item}`}
                aria-checked={limitedToOne}
                disabled={!canWrite || busy}
                onClick={() => void persist({
                  ...settings,
                  singleEntryTurnOptions: limitedToOne
                    ? settings.singleEntryTurnOptions.filter((turn) => turn !== item)
                    : [...settings.singleEntryTurnOptions, item],
                })}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${limitedToOne ? "bg-blue-600" : "bg-slate-300"}`}
              >
                <span className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${limitedToOne ? "translate-x-5" : "translate-x-0.5"}`} />
              </button>
              <span className="text-xs font-medium text-slate-500">One entry</span>
              {canWrite && <button type="button" disabled={busy} onClick={() => void persist({
                ...settings,
                turnOptions: settings.turnOptions.filter((entry) => entry !== item),
                singleEntryTurnOptions: settings.singleEntryTurnOptions.filter((turn) => turn !== item),
              })} className="grid h-8 w-8 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" aria-label={`Delete ${item}`}><Trash2 size={15} /></button>}
            </div>
          </div>;
        })}
        {!settings.turnOptions.length && <p className="px-4 py-6 text-sm text-slate-500">No turn options added yet.</p>}
      </div>
    </section>
  );
}
