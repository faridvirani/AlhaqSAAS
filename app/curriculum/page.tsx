import { CurriculumChecklist } from "@/components/curriculum-checklist";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import curriculumData from "@/lib/curriculum-data.json";

export default function CurriculumPage() {
  return (
    <AppShell>
      <PageHeader
        title="Curriculum Checklist"
        subtitle={`Academic year ${curriculumData.academicYear} · Class and overall REC progress across ${curriculumData.classes.length} classes.`}
      />
      <CurriculumChecklist classes={curriculumData.classes} />
    </AppShell>
  );
}
