import { MisAttendance } from "@/components/mis-attendance";
import { MisTabs } from "@/components/mis-tabs";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";

export default function MisAttendancePage() {
  return (
    <AppShell>
      <PageHeader
        title="Student Attendance"
        subtitle="Record and review student attendance by class and subject."
      />
      <MisTabs />
      <MisAttendance />
    </AppShell>
  );
}
