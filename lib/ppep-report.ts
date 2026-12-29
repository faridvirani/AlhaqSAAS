import { PpepParent, PpepSession } from "./data";

const splitLinks = (value?: string) => (value || "")
  .split(/[\s,]+/)
  .map((link) => link.trim())
  .filter(Boolean);

export async function printPpepSessionReport(session: PpepSession, parents: PpepParent[], studentCount: number) {
  const reportWindow = window.open("", "_blank", "width=1200,height=1000");
  if (!reportWindow) throw new Error("Please allow pop-ups to create the PDF report.");

  const parentForParticipant = (participant: PpepSession["participants"][number]) =>
    parents.find((parent) => parent.id === participant.parentId || parent.fullName === participant.name);
  const maleParents = session.participants.filter((participant) => parentForParticipant(participant)?.relationship.trim().toLowerCase() === "father").length;
  const femaleParents = session.participants.filter((participant) => parentForParticipant(participant)?.relationship.trim().toLowerCase() === "mother").length;
  const mediaUrl = splitLinks(session.audioVideoLink || session.picturesLink)[0] || "";
  const reportData = {
    recName: "AL-HAQ REC",
    program: "PPEP",
    sessionType: session.title || "Parent Session",
    title: session.topic || session.title || "Parent Session",
    date: session.date,
    speaker: session.speakerName || "Not provided",
    totalParents: session.participants.length,
    maleParents,
    femaleParents,
    studentsCovered: studentCount,
    feedback: session.overallFeedback?.trim() || "No feedback recorded.",
    mediaUrl,
  };

  try {
    const response = await fetch("/DESIGNCODE/PPEP_Dynamic_Report.html", { cache: "no-store" });
    if (!response.ok) throw new Error(`Unable to load the PPEP report template (${response.status}).`);
    const template = await response.text();
    const dataScript = `<script>window.INITIAL_REPORT_DATA=${JSON.stringify(reportData).replace(/</g, "\\u003c")};</script>`;
    const printScript = `<script>window.addEventListener('load',async function(){await document.fonts.ready;await Promise.all(Array.from(document.images).map(function(image){return image.decode?image.decode().catch(function(){}):Promise.resolve();}));window.print();});</script>`;
    reportWindow.document.open();
    reportWindow.document.write(template.replace("</head>", `${dataScript}${printScript}</head>`));
    reportWindow.document.close();
    reportWindow.focus();
  } catch (error) {
    reportWindow.close();
    throw error;
  }
}
