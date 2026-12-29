import {SfcObservations} from "@/components/sfc-observations";
import {AppShell} from "@/components/sidebar";
import {PageHeader} from "@/components/ui";
import curriculumData from "@/lib/curriculum-data.json";

export default function SfcObservationPage(){
 return <AppShell><PageHeader title="SFC Observations" subtitle="Create and review SFC class observations linked to the curriculum."/><SfcObservations classes={curriculumData.classes}/></AppShell>;
}
