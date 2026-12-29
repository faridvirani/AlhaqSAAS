export type RoleResponsibility = {
  position: string;
  definition: string;
  basis: string;
  responsibilities: string[];
  boundary: string;
};

export const ROLE_RESPONSIBILITIES: Record<string, RoleResponsibility> = {
  Chairperson: {
    position: "Chairperson",
    definition:
      "Provide overall direction, monitoring, coordination, and accountability.",
    basis: "Official responsibilities in the REC Policy Manual, pages 31–32.",
    responsibilities: [
      "Provide overall leadership and guidance to the RECC in academic, strategic, and operational matters. (Policy p. 31)",
      "Assign portfolios to RECC members in consultation with the Honorary Secretary, Member Finance, and Headteacher. (Policy p. 31)",
      "Work with the RECC to develop and implement strategic plans for smooth and effective REC functioning. (Policy p. 31)",
      "Maintain cordial and respectful relationships among RECC members and stakeholders. (Policy p. 31)",
      "Ensure REC activities remain aligned with the overall mission of ITREB Pakistan. (Policy p. 31)",
      "Ensure RECC meetings are conducted regularly. (Policy p. 31)",
      "Monitor portfolio members’ performance and provide support and guidance where required. (Policy p. 31)",
      "Ensure financial resources are properly managed in coordination with the Honorary Secretary, Member Finance, and committee members. (Policy p. 31)",
      "Liaise closely with the Local Board and respective Mukhi/Kamadia Saheban. (Policy p. 31)",
      "Assist the Headteacher in resolving disputes when requested or required. (Policy p. 31)",
      "Conduct SWOT analysis with the RECC and prepare annual REC targets. (Policy p. 32)",
      "Empower the Honorary Secretary to continue the responsibilities and services during the Chairperson’s absence. (Policy p. 32)",
    ],
    boundary:
      "The Chairperson provides direction, monitoring, coordination, and accountability, but should not personally take over every portfolio’s operational responsibilities.",
  },
  "Honorary Secretary": {
    position: "Honorary Secretary",
    definition: "Lead, coordinate, approve, monitor, and ensure follow-up.",
    basis:
      "Official responsibilities defined in the REC Policy Manual, page 33.",
    responsibilities: [
      "Support the Chairperson in strategic decision-making, planning, and implementation of academic and administrative matters.",
      "Handle official correspondence with stakeholders according to decisions or instructions of the Chairperson or RECC.",
      "Maintain official correspondence, circulars, meeting records, and documentation.",
      "Organize and co-conduct RECC and REC meetings.",
      "Prepare meeting minutes and ensure timely submission to the Local Board.",
      "Develop action charts from meeting decisions and ensure proper follow-up.",
      "Facilitate RECC members in preparing and submitting reports.",
      "Facilitate the Headteacher, teachers, and Admin Member in administrative matters where required.",
      "Ensure all official REC records are properly maintained.",
      "Ensure proper handing-over documentation when office bearers change.",
      "Fulfil Chairperson responsibilities in the Chairperson’s absence as provided by policy.",
    ],
    boundary:
      "The Honorary Secretary is the overall lead of the Secretariat team, including Joint and Associate Joint Honorary Secretaries.",
  },
  "Joint Honorary Secretary": {
    position: "Joint Honorary Secretary",
    definition: "Lead delegated work, supervise execution, and report upward.",
    basis:
      "Internal role aligned with the Honorary Secretary framework in the REC Policy Manual, page 33.",
    responsibilities: [
      "Work under the overall direction of the Honorary Secretary.",
      "Take responsibility for administrative areas delegated by the Honorary Secretary.",
      "Lead assigned events, projects, meetings, or management follow-ups rather than merely assisting.",
      "Coordinate action points, timelines, responsibilities, and status updates for assigned work.",
      "Ensure assigned decisions are followed through and report progress to the Honorary Secretary.",
      "Coordinate with the Headteacher and portfolio members when required without taking over their authority.",
      "Supervise and delegate appropriate work to Associate Joint Honorary Secretaries.",
      "Review Associate Joint Honorary Secretaries’ work and ensure completion before escalation.",
      "Act as backup for selected Secretariat responsibilities only within delegated authority.",
      "Maintain continuity of administrative work without creating parallel Secretariat authority.",
      "Escalate major decisions, policy matters, disputes, and sensitive issues to the Honorary Secretary.",
      "Support development of other members and Secretariat succession capacity.",
    ],
    boundary:
      "The Joint Honorary Secretary may lead delegated work, but the overall Secretariat remains under the Honorary Secretary.",
  },
  "Associate Joint Honorary Secretary": {
    position: "Associate Joint Honorary Secretary",
    definition:
      "Own and execute delegated work, coordinate the team, and report through the Joint Honorary Secretary.",
    basis:
      "Internal community role aligned with the Honorary Secretary framework in the REC Policy Manual, page 33.",
    responsibilities: [
      "Work primarily under the direction of the Joint Honorary Secretary.",
      "Take full ownership of specifically assigned operational tasks, events, or projects.",
      "Lead assigned work from planning through completion.",
      "Prepare task plans, timelines, follow-ups, and progress updates.",
      "Coordinate with relevant portfolio members and volunteers for execution.",
      "Report routine progress primarily to the Joint Honorary Secretary.",
      "Escalate major issues through the Joint Honorary Secretary to the Honorary Secretary.",
      "Maintain records and documentation for assigned projects and tasks.",
      "Support meeting preparation, action-point tracking, event coordination, and administrative follow-up when delegated.",
      "Lead assigned events or projects without assuming authority over another member’s permanent portfolio.",
      "Do not interfere in academic, finance, Headteacher, or other portfolio matters unless specifically assigned to coordinate.",
      "Provide temporary task coverage without assuming the unavailable person’s position or full authority.",
      "Develop capacity for increasing responsibility, succession, and backup support.",
    ],
    boundary:
      "The Associate Joint Honorary Secretary has ownership of delegated work, but that ownership is limited to the assigned responsibility.",
  },
  Headteacher: {
    position: "Headteacher",
    definition:
      "Lead, supervise, and manage all day-to-day and academic activities of the REC.",
    basis: "Official responsibilities in the REC Policy Manual, pages 35–36.",
    responsibilities: [
      "Lead, supervise, and manage all activities of the REC. (Policy p. 35)",
      "Manage day-to-day REC affairs according to policy guidelines. (Policy p. 35)",
      "Ensure discipline is properly maintained. (Policy p. 35)",
      "Ensure implementation of the Ta’lim Curriculum. (Policy p. 35)",
      "Support and guide teachers in lesson planning and classroom teaching. (Policy p. 35)",
      "Work toward 100% student registration and optimal attendance. (Policy p. 35)",
      "Ensure students have the required curriculum books and learning resources. (Policy p. 35)",
      "Ensure continuous assessment of student learning. (Policy p. 35)",
      "Recruit teachers according to REC policy. (Policy p. 35)",
      "Submit required reports to the Local Board on time. (Policy p. 35)",
      "Arrange additional academic and development programs for teachers and students. (Policy p. 35)",
      "Work closely with the RECC, Local Board, Mukhi/Kamadia Saheban, and other stakeholders. (Policy p. 35)",
      "Ensure at least two formal Parent-Teacher Meetings are organized yearly. (Policy p. 35)",
      "Ensure adequate REC human resources in consultation with the RECC. (Policy p. 35)",
      "Allocate teachers and classes based on training and capacity. (Policy p. 35)",
      "Finalize class timetables with the Learning Coordinator and Class Teacher. (Policy p. 35)",
      "Conduct monthly teachers’ meetings and communicate outcomes to the RECC. (Policy p. 36)",
      "Maintain a positive and conducive environment for teaching and non-teaching staff. (Policy p. 36)",
      "Observe classes for at least 20% of REC time. (Policy p. 36)",
    ],
    boundary:
      "Academic and day-to-day ownership remains with the Headteacher. Temporary operational work may be delegated, but the delegate does not automatically become Headteacher.",
  },
  "Assistant Headteacher": {
    position: "Assistant Headteacher",
    definition:
      "Support and report to the Headteacher in day-to-day REC and academic operations.",
    basis: "Official responsibilities in the REC Policy Manual, page 45.",
    responsibilities: [
      "Support and report to the Headteacher in day-to-day REC affairs and Ta’lim Curriculum implementation. (Policy p. 45)",
      "Support the Headteacher in leading, supervising, and managing REC activities. (Policy p. 45)",
      "Assist in maintaining discipline and compliance with REC policies. (Policy p. 45)",
      "Collaborate with the Headteacher in implementing the Ta’lim Curriculum. (Policy p. 45)",
      "Guide and support teachers in lesson planning and classroom teaching. (Policy p. 45)",
      "Assist with student registration and attendance targets. (Policy p. 45)",
      "Support access to curriculum books and learning resources. (Policy p. 45)",
      "Assist in continuous assessment of students. (Policy p. 45)",
      "Help organize additional programs and activities for teachers and students. (Policy p. 45)",
      "Assist with Parent-Teacher Meetings and parent communication. (Policy p. 45)",
      "Assist in teacher and class allocation based on training and capacity. (Policy p. 45)",
      "Support teacher motivation and professional development. (Policy p. 45)",
      "Assist in finalizing timetables with the Learning Coordinator and Class Teacher. (Policy p. 45)",
      "Assist with monthly teachers’ meetings and communication of outcomes to the RECC. (Policy p. 45)",
      "Participate in classroom observations for quality assurance. (Policy p. 45)",
    ],
    boundary:
      "The AHT supports and reports to the Headteacher; it is not a parallel Headteacher role. Temporary coverage grants delegated task responsibility, not permanent position authority.",
  },
  Teacher: {
    position: "Teacher",
    definition:
      "Maintain and update curriculum delivery progress for the assigned REC classes.",
    basis: "Application access role for curriculum implementation.",
    responsibilities: [
      "View the main Dashboard and Calendar.",
      "View and update curriculum themes, topics, dates, and progress.",
      "Add curriculum themes and topics when required.",
      "View and download curriculum reports.",
      "Work within the curriculum area without event or administration editing access.",
    ],
    boundary:
      "Teachers cannot remove curriculum topics, edit events, manage people or roles, change settings, or access administrative sections.",
  },
  "Finance Member": {
    position: "Finance Member",
    definition:
      "Lead REC financial processes, records, budgeting, reporting, and asset control.",
    basis:
      "Official Member Finance responsibilities in the REC Policy Manual, page 34.",
    responsibilities: [
      "Take the lead in all financial matters of the REC. (Policy p. 34)",
      "Maintain expense records and manage budgeting and planning for annual programs. (Policy p. 34)",
      "Maintain REC funds and issue proper receipts or credit vouchers. (Policy p. 34)",
      "Ensure vouchers are properly authorized, numbered, and dated. (Policy p. 34)",
      "Ensure expenses follow the RE Expenditure SOP and required office-bearer approvals. (Policy p. 34)",
      "Submit monthly receipts, payment statements, and accounts for approval. (Policy p. 34)",
      "Maintain books of accounts and keep records in safe custody. (Policy p. 34)",
      "Maintain the REC assets register and conduct annual physical inventory. (Policy p. 34)",
      "Conduct an internal audit of accounts and assets every six months and submit it to the RECC. (Policy p. 34)",
      "Prepare the annual RECC budget and present it for approval. (Policy p. 34)",
      "Submit required financial reports and fixed-asset lists. (Policy p. 34)",
      "Present event income and expenditure and explain variances to the Chairperson within the required timeframe. (Policy p. 34)",
      "Ensure proper transfer of financial records when office bearers change. (Policy p. 34)",
    ],
    boundary:
      "Member Finance owns financial processes and records, subject to the required approval structure. Financial authority does not automatically transfer during temporary absence.",
  },
};

export const getRoleResponsibility = (position: string) =>
  ROLE_RESPONSIBILITIES[position] || null;
