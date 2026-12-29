import { ClipboardCheck, ClipboardPlus, Clock3, FolderKanban, Users } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/sidebar";
import { Badge, PageHeader } from "@/components/ui";
import { portfolioSections } from "@/lib/portfolio-sections";
import { AvdBookings } from "@/components/avd-bookings";
import { PpepSessions } from "@/components/ppep-sessions";
import { Library } from "@/components/library";
import { LibraryWorkspace } from "@/components/library-workspace";
import { RitualProceedingPage } from "@/components/ritual-proceeding";
import { WaezPortfolioHome } from "@/components/waez-home";
import { AccessAttendanceReport } from "@/components/access-attendance-report";

export const dynamicParams = false;

export function generateStaticParams() {
  return portfolioSections.map((item) => ({ section: item.slug }));
}

export default async function PortfolioSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const item = portfolioSections.find((entry) => entry.slug === section);
  if (!item) notFound();
  if (section === "avd") return <AvdBookings />;
  if (section === "ppep") return <PpepSessions />;
  if (section === "library") return <LibraryWorkspace />;
  if (section === "waez") return <WaezPortfolioHome />;
  if (section === "ritual") return <RitualProceedingPage />;
  if (section === "access") return <AccessAttendanceReport />;
  return (
    <AppShell>
      <PageHeader
        title={item.title}
        subtitle="REC Portfolio"
        action={<Badge tone="amber">In Process</Badge>}
      />
      {section === "mis" ? (
        <section className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/portfolio/mis/hr-data"
            className="card p-6 transition hover:border-blue-200 hover:shadow-sm"
          >
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-blue-50 text-primary">
              <Users size={22} />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              Registration Data
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Create and view the REC registration register.
            </p>
            <span className="mt-4 inline-block text-sm font-semibold text-primary">
              Open Registration Data
            </span>
          </Link>
          <Link
            href="/portfolio/mis/admission"
            className="card p-6 transition hover:border-blue-200 hover:shadow-sm"
          >
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
              <ClipboardPlus size={22} />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              Admission
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Create student admissions, reuse parent details, and manage drafts.
            </p>
            <span className="mt-4 inline-block text-sm font-semibold text-primary">
              Open Admission
            </span>
          </Link>
          <Link
            href="/portfolio/mis/attendance"
            className="card p-6 transition hover:border-blue-200 hover:shadow-sm"
          >
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-amber-50 text-amber-700">
              <ClipboardCheck size={22} />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">
              Attendance
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Open the MIS attendance portal to record and review attendance.
            </p>
            <span className="mt-4 inline-block text-sm font-semibold text-primary">
              Open Attendance
            </span>
          </Link>
          <Link
            href="/portfolio/mis/teachers"
            className="card p-6 transition hover:border-blue-200 hover:shadow-sm"
          >
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-violet-50 text-violet-700">
              <Users size={22} />
            </div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Teacher &amp; Other Attendance</h2>
            <p className="mt-2 text-sm text-slate-500">
              Record daily attendance for teachers and other active staff.
            </p>
            <span className="mt-4 inline-block text-sm font-semibold text-primary">
              Open Staff Attendance
            </span>
          </Link>
        </section>
      ) : (
        <section className="card p-8 text-center sm:p-12">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-primary">
            <FolderKanban size={25} />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            {item.title} Portfolio
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">
            This portfolio page is currently in process. Its records, documents,
            and reporting tools will be added here.
          </p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-amber-100 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
            <Clock3 size={14} />
            In Process
          </div>
        </section>
      )}
    </AppShell>
  );
}
