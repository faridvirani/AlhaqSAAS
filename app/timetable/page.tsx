import { AcademicTimetable } from "@/components/academic-timetable";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import curriculumData from "@/lib/curriculum-data.json";

export default function TimetablePage() {
  return (
    <AppShell>
      <PageHeader title="Timetable" subtitle="Create a weekly timetable for each class using subjects configured in MIS settings." />
      <AcademicTimetable classes={curriculumData.classes.map((item) => ({ id: item.id, name: item.sheetName }))} />
    </AppShell>
  );
}
