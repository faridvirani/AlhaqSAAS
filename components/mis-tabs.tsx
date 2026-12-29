"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardCheck, ClipboardPlus, Settings2, Users } from "lucide-react";

const items = [
  { label: "Registration Data", href: "/portfolio/mis/hr-data", Icon: Users },
  { label: "Admission", href: "/portfolio/mis/admission", Icon: ClipboardPlus },
  { label: "Attendance", href: "/portfolio/mis/attendance", Icon: ClipboardCheck },
  { label: "Staff Attendance", href: "/portfolio/mis/teachers", Icon: Users },
  { label: "Data Settings", href: "/portfolio/mis/data-settings", Icon: Settings2 },
];

export function MisTabs() {
  const pathname = usePathname();
  return (
    <nav className="mb-4 grid grid-cols-2 gap-1 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1 shadow-sm ring-1 ring-slate-900/[0.02] sm:grid-cols-3 lg:grid-cols-5">
      {items.map(({ label, href, Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`inline-flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-center text-[10px] font-semibold leading-tight transition sm:min-h-10 sm:flex-row sm:gap-2 sm:px-4 sm:py-0 sm:text-sm ${
              active
                ? "bg-primary text-white shadow-md"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Icon size={16} className="shrink-0" />
            <span className="min-w-0">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
