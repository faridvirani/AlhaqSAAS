import { AcademicTeachers } from "@/components/academic-teachers";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import curriculumData from "@/lib/curriculum-data.json";

export default function TeachersPage() {
  return (
    <AppShell>
      <PageHeader title="Teachers" subtitle="People marked as Teacher in Registration Data." />
      <AcademicTeachers classes={curriculumData.classes.map((item) => ({ id: item.id, name: item.sheetName }))} />
    </AppShell>
  );
}
