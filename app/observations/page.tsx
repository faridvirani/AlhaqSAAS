"use client";

import { useState } from "react";
import { Check, ClipboardCheck, School } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { ClassroomObservations } from "@/components/classroom-observations";
import { SfcObservations } from "@/components/sfc-observations";
import { PageHeader } from "@/components/ui";
import curriculumData from "@/lib/curriculum-data.json";

export default function ObservationsPage() {
  const [tab, setTab] = useState<"sfc" | "classroom">("sfc");
  const modes = [
    {
      id: "sfc" as const,
      title: "SFC Observation",
      shortTitle: "SFC",
      description: "Review teaching practice with the E, G, S and NA scale.",
      Icon: ClipboardCheck,
    },
    {
      id: "classroom" as const,
      title: "Classroom Observation",
      shortTitle: "Classroom",
      description: "Complete the detailed classroom review using the 1–4 scale.",
      Icon: School,
    },
  ];
  const activeMode = modes.find((mode) => mode.id === tab)!;

  return (
    <AppShell>
      <PageHeader
        title="Observations"
        subtitle="One workspace for teaching observations and review records."
        action={
          <span className="chip hidden sm:inline-flex">Academic workspace</span>
        }
      />
      <section className="mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
        <div className="border-b border-slate-100 bg-gradient-to-r from-slate-50 to-blue-50/60 px-4 py-3 sm:px-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
            Select observation type
          </p>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Switch between tools without leaving this page.
          </p>
        </div>
        <div
          className="grid grid-cols-2 gap-2 p-2 sm:gap-3 sm:p-3"
          role="tablist"
          aria-label="Observation type"
        >
          {modes.map(({ id, title, shortTitle, description, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(id)}
                className={`group relative flex min-h-20 items-center gap-3 rounded-xl border p-3 text-left transition sm:min-h-28 sm:p-4 ${
                  active
                    ? "border-primary bg-primary text-white shadow-lg shadow-blue-900/10"
                    : "border-slate-200 bg-white text-slate-700 hover:border-blue-200 hover:bg-blue-50/50"
                }`}
              >
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl sm:h-12 sm:w-12 ${
                    active
                      ? "bg-white/15 text-white"
                      : "bg-blue-50 text-primary"
                  }`}
                >
                  <Icon size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold sm:hidden">
                    {shortTitle}
                  </span>
                  <span className="hidden text-base font-bold sm:block">
                    {title}
                  </span>
                  <span
                    className={`mt-1 hidden text-xs leading-5 sm:block ${active ? "text-blue-100" : "text-slate-500"}`}
                  >
                    {description}
                  </span>
                </span>
                {active && (
                  <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-white text-primary sm:right-3 sm:top-3">
                    <Check size={13} strokeWidth={3} />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>
      <div className="mb-3 flex items-center gap-2 px-1">
        <activeMode.Icon size={18} className="text-primary" />
        <h2 className="text-sm font-bold text-slate-900 sm:text-base">
          {activeMode.title}
        </h2>
      </div>
      <div role="tabpanel">
        {tab === "sfc" ? (
          <SfcObservations classes={curriculumData.classes} />
        ) : (
          <ClassroomObservations classes={curriculumData.classes} />
        )}
      </div>
    </AppShell>
  );
}
