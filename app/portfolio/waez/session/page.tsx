import { WaezSessions } from "@/components/waez-sessions";
import curriculum from "@/lib/waez-curriculum-data.json";

export default function WaezSessionPage() {
  const curriculumItems = curriculum.map(({ module, theme, topic }) => ({ module, theme, topic }));
  return <WaezSessions curriculumItems={curriculumItems} />;
}
