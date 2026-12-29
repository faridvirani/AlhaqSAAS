import {AppShell} from "@/components/sidebar";
import {PageHeader} from "@/components/ui";
import {ClassroomObservations} from "@/components/classroom-observations";
import curriculumData from "@/lib/curriculum-data.json";

export default function ClassroomObservationPage(){
 return <AppShell><PageHeader title="Classroom Observation" subtitle="Record classroom observations using the standard 1–4 performance scale."/><ClassroomObservations classes={curriculumData.classes}/></AppShell>;
}
