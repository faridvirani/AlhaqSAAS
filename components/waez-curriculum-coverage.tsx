"use client";

import { useEffect, useMemo, useState } from "react";
import { WaezSession } from "@/lib/data";
import { subscribeWaezSessions } from "@/lib/realtime-data";

type CurriculumRow = { module: string; theme: string; topic: string; allocatedHours: string };

function karachiDate() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

function progressBar(complete: number, total: number) {
  return total ? Math.round((complete / total) * 100) : 0;
}

export function WaezCurriculumCoverage({ rows }: { rows: CurriculumRow[] }) {
  const [sessions, setSessions] = useState<WaezSession[]>([]);
  const [today, setToday] = useState(karachiDate);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    const stop = subscribeWaezSessions(setSessions, setLoadError);
    const timer = window.setInterval(() => setToday(karachiDate()), 60_000);
    return () => {
      stop();
      window.clearInterval(timer);
    };
  }, []);

  const modules = useMemo(() => Array.from(new Set(rows.map((row) => row.module))), [rows]);
  const completedTopics = useMemo(() => {
    const topicOccurrences = new Map<string, number>();
    rows.forEach((row) => topicOccurrences.set(row.topic.trim().toLocaleLowerCase(), (topicOccurrences.get(row.topic.trim().toLocaleLowerCase()) || 0) + 1));

    return new Set(rows.filter((row) => sessions.some((session) => {
      if (!session.date || session.date > today || session.topic.trim().toLocaleLowerCase() !== row.topic.trim().toLocaleLowerCase()) return false;
      if (session.module && session.module !== row.module) return false;
      if (session.theme && session.theme !== row.theme) return false;
      const isLegacySession = !session.module && !session.theme;
      return !isLegacySession || topicOccurrences.get(row.topic.trim().toLocaleLowerCase()) === 1;
    })).map((row) => `${row.module}::${row.theme}::${row.topic}`));
  }, [rows, sessions, today]);

  const moduleCoverage = useMemo(() => modules.map((module) => {
    const moduleRows = rows.filter((row) => row.module === module);
    const complete = moduleRows.filter((row) => completedTopics.has(`${row.module}::${row.theme}::${row.topic}`)).length;
    return { module, total: moduleRows.length, complete, percent: progressBar(complete, moduleRows.length) };
  }), [completedTopics, modules, rows]);

  const completedCount = rows.filter((row) => completedTopics.has(`${row.module}::${row.theme}::${row.topic}`)).length;
  const overallPercent = progressBar(completedCount, rows.length);

  return <section className="mb-5 space-y-3" aria-label="Curriculum coverage">
    <div className="card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-slate-900">Overall Curriculum Coverage</h2>
          <p className="mt-1 text-sm text-slate-600">{completedCount} of {rows.length} topics completed · {overallPercent}%</p>
        </div>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-bold text-blue-700">{overallPercent}%</span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Overall curriculum coverage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={overallPercent}>
        <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${overallPercent}%` }} />
      </div>
    </div>

    <div className="grid gap-3 sm:grid-cols-2">
      {moduleCoverage.map(({ module, total, complete, percent }) => <article key={module} className="card p-4">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-800">{module}</h3>
          <span className="shrink-0 text-xs font-semibold text-slate-600">{complete}/{total} · {percent}%</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`${module} coverage`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
        </div>
      </article>)}
    </div>
    {loadError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">Unable to load Waez sessions: {loadError}</p>}
  </section>;
}
