import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import { HrData } from "@/components/hr-data";
import { MisTabs } from "@/components/mis-tabs";
export default function HrDataPage() {
  return (
    <AppShell>
      <PageHeader
        title="Registration Data"
        subtitle="Create and manage REC registration records."
      />
      <MisTabs />
      <HrData />
    </AppShell>
  );
}
