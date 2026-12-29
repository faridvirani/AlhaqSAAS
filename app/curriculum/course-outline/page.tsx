import { CourseOutline } from "@/components/course-outline";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import curriculumData from "@/lib/curriculum-data.json";

export default function CourseOutlinePage() {
  return <AppShell>
    <PageHeader title="Course Outline" subtitle={`Browse themes and topics by class for academic year ${curriculumData.academicYear}.`} />
    <CourseOutline classes={curriculumData.classes} academicYear={curriculumData.academicYear} />
  </AppShell>;
}
