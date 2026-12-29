import { Admission } from "@/components/admission";
import { MisTabs } from "@/components/mis-tabs";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";

export default function AdmissionPage() {
  return (
    <AppShell>
      <PageHeader
        title="Student Admission"
        subtitle="Create, review, and manage REC student admissions."
      />
      <MisTabs />
      <Admission />
    </AppShell>
  );
}
