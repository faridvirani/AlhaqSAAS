"use client";

import Link from "next/link";
import { ClipboardCheck, Settings2, Users, School } from "lucide-react";

type AccessTabId = "attendance" | "class-attendance" | "teacher-attendance" | "students" | "settings";

const items = [
  { id: "attendance", label: "Attendance", href: "/portfolio/access", Icon: ClipboardCheck },
  { id: "class-attendance", label: "Class-wise Attendance", href: "/portfolio/access/class-attendance", Icon: School },
  { id: "teacher-attendance", label: "Teacher Attendance Total", href: "/portfolio/access/teacher-attendance", Icon: ClipboardCheck },
  { id: "students", label: "Student Access", href: "/portfolio/access/students", Icon: Users },
  { id: "settings", label: "Data Settings", href: "/portfolio/access/data-settings", Icon: Settings2 },
];

export function AccessTabs({ activeTab }: { activeTab: AccessTabId }) {
  return <nav className="mb-4 grid grid-cols-2 gap-1 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1 shadow-sm ring-1 ring-slate-900/[0.02] sm:grid-cols-3 xl:grid-cols-5">
    {items.map(({ id, label, href, Icon }) => {
      const active = id === activeTab;
      return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`inline-flex min-h-10 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1 py-2 text-[11px] font-semibold leading-none transition sm:gap-2 sm:px-3 sm:text-sm ${active ? "bg-primary text-white shadow-md" : "text-slate-600 hover:bg-slate-50"}`}>
        <Icon size={14} className="shrink-0 sm:h-4 sm:w-4" />{label}
      </Link>;
    })}
  </nav>;
}
