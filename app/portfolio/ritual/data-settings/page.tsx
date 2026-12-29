import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/sidebar";
import { PageHeader } from "@/components/ui";
import { RitualDataSettingsPanel } from "@/components/ritual-data-settings";

export default function RitualDataSettingsPage() {
  return (
    <AppShell>
      <PageHeader title="Ritual Settings" subtitle="Manage values used in the Ritual Proceeding form." action={<Link href="/portfolio/ritual" className="btn-secondary"><ArrowLeft size={15} /> Back to Ritual</Link>} />
      <RitualDataSettingsPanel />
    </AppShell>
  );
}
