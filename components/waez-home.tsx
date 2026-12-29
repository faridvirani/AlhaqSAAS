import Link from "next/link";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import { WaezCurriculumCoverage } from "@/components/waez-curriculum-coverage";
import curriculum from "@/lib/waez-curriculum-data.json";

export function WaezPortfolioHome() {
  const moduleCount = new Set(curriculum.map((row) => row.module)).size;

  return (
    <AppShell>
      <PageHeader
        title="Waez Curriculum"
        subtitle={`${curriculum.length} topics across ${moduleCount} modules.`}
        action={
          <Link href="/portfolio/waez/session" className="btn-secondary">
            Waez Session
          </Link>
        }
      />
      <WaezCurriculumCoverage rows={curriculum} />
      <section className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="w-56 border-b border-slate-200 px-4 py-3">Module</th>
                <th scope="col" className="w-56 border-b border-slate-200 px-4 py-3">Theme</th>
                <th scope="col" className="border-b border-slate-200 px-4 py-3">Topic / Project</th>
                <th scope="col" className="w-36 border-b border-slate-200 px-4 py-3">Allocated Hours</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {curriculum.map((row, index) => (
                <tr key={`${row.module}-${row.theme}-${row.topic}-${index}`} className="align-top hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-medium text-slate-700">{row.module}</td>
                  <td className="px-4 py-3 text-slate-600">{row.theme}</td>
                  <td className="px-4 py-3 text-slate-800">{row.topic}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">{row.allocatedHours}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </AppShell>
  );
}
