import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { LeadDataSettingsPanel } from "@/components/lead-data-settings";
import { LeadGuard } from "@/components/lead-guard";
import { PageHeader } from "@/components/ui";

export default function LeadDataSettingsPage() {
  return (
    <AppShell>
      <LeadGuard>
        <PageHeader
          title="Lead Data Settings"
          subtitle="Manage separate reference lists without changing existing system data."
          action={
            <Link href="/settings" className="btn-secondary">
              <ArrowLeft size={15} /> Back to Settings
            </Link>
          }
        />
        <LeadDataSettingsPanel />
      </LeadGuard>
    </AppShell>
  );
}
