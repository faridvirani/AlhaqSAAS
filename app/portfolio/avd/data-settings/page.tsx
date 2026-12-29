import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { AvdDataSettingsPanel } from "@/components/avd-data-settings";
import { PageHeader } from "@/components/ui";

export default function AvdDataSettingsPage() {
  return (
    <AppShell>
      <PageHeader title="AVD Data Settings" subtitle="Manage reusable values used by the AVD Requisition Form." action={<Link href="/portfolio/avd" className="btn-secondary"><ArrowLeft size={15} /> Back to requisitions</Link>} />
      <AvdDataSettingsPanel />
    </AppShell>
  );
}
