import { MisDataSettingsPanel } from "@/components/mis-data-settings";
import { MisTabs } from "@/components/mis-tabs";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";

export default function MisDataSettingsPage() {
  return (
    <AppShell>
      <PageHeader
        title="MIS Data Settings"
        subtitle="Manage reusable building values and online location data."
      />
      <MisTabs />
      <MisDataSettingsPanel />
    </AppShell>
  );
}
