import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import { MisStaffAttendance } from "@/components/mis-staff-attendance";
import { MisTabs } from "@/components/mis-tabs";

export default function MisStaffAttendancePage() {
  return (
    <AppShell>
      <PageHeader
        title="Teacher & Other Attendance"
        subtitle="Record attendance for teachers and other active staff."
      />
      <MisTabs />
      <MisStaffAttendance />
    </AppShell>
  );
}
