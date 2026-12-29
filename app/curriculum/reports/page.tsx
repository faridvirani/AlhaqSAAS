import {CurriculumReports} from "@/components/curriculum-reports";
import {AppShell} from "@/components/sidebar";
import {PageHeader} from "@/components/ui";
import curriculumData from "@/lib/curriculum-data.json";

export default function CurriculumReportsPage(){
 return <AppShell><PageHeader title="Curriculum Reports" subtitle={`Class-wise, monthly and overall REC reporting for academic year ${curriculumData.academicYear}.`}/><CurriculumReports classes={curriculumData.classes}/></AppShell>;
}
