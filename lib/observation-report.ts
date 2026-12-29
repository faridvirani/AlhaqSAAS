import { ClassroomObservation, SfcObservation } from "./data";

function escapeHtml(value: string | number | undefined) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function detail(label: string, value: string | undefined) {
  return `<div class="detail"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || "Not recorded")}</strong></div>`;
}

function section(title: string, content: string) {
  return `<section><h2>${escapeHtml(title)}</h2>${content}</section>`;
}

function fileNamePart(value: string) {
  return value
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function observationFileName(
  type: "SFC" | "ClassObservation",
  className: string,
  teacherName: string,
  observerName: string,
) {
  return [type, className, teacherName, observerName]
    .map(fileNamePart)
    .filter(Boolean)
    .join("-");
}

function printReport(title: string, subtitle: string, body: string, fileName: string) {
  const reportWindow = window.open("", "_blank", "width=1000,height=900");
  if (!reportWindow) throw new Error("Please allow pop-ups to create the PDF report.");

  try {
    reportWindow.document.open();
    reportWindow.document.write(`<!doctype html>
      <html><head><meta charset="utf-8"><title>${escapeHtml(fileName)}</title>
      <style>
        @page{size:A4 portrait;margin:14mm}*{box-sizing:border-box}
        body{font-family:Arial,Helvetica,sans-serif;color:#172033;margin:0;font-size:11px;line-height:1.5}
        header{background:#123b63;color:#fff;padding:20px 22px;border-radius:10px;margin-bottom:16px}
        .brand{font-size:10px;letter-spacing:.16em;text-transform:uppercase;color:#bfdbfe;font-weight:700}
        h1{font-size:22px;line-height:1.2;margin:7px 0 4px}header p{margin:0;color:#dbeafe;font-size:11px}
        .details{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 16px}
        .detail{border:1px solid #dbe4ef;border-radius:7px;padding:8px 10px;min-height:48px}
        .detail span{display:block;color:#64748b;font-size:9px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:2px}
        .detail strong{font-size:11px;white-space:pre-wrap;overflow-wrap:anywhere}
        section{margin:15px 0;break-inside:avoid}h2{font-size:13px;color:#123b63;margin:0 0 7px;padding-bottom:5px;border-bottom:1px solid #cbd5e1}
        table{width:100%;border-collapse:collapse;font-size:10px;line-height:1.4}thead{display:table-header-group}tr{break-inside:avoid}
        th{background:#eaf1f8;color:#123b63;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.04em}
        th,td{border:1px solid #dbe4ef;padding:6px 8px;vertical-align:top}
        td:last-child,th:last-child{width:95px}.rating{font-weight:700;color:#123b63;white-space:nowrap}
        .comment{border:1px solid #dbe4ef;background:#f8fafc;border-radius:7px;padding:10px;white-space:pre-wrap;overflow-wrap:anywhere;min-height:34px}
        .empty{color:#64748b;font-style:italic}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:30px;break-inside:avoid}
        .signature{border-top:1px solid #64748b;padding-top:6px;color:#64748b;font-size:9px}
        footer{margin-top:22px;padding-top:8px;border-top:1px solid #dbe4ef;color:#64748b;font-size:9px}
        @media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
      </style></head><body>
      <header><div class="brand">AL-HAQ REC · Observation Record</div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p></header>
      ${body}
      <footer>Generated ${escapeHtml(new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }))} · Al-Haq REC</footer>
      <script>window.addEventListener('load',function(){window.focus();window.print()});</script>
      </body></html>`);
    reportWindow.document.close();
  } catch (error) {
    reportWindow.close();
    throw error;
  }
}

export function printSfcObservationReport(item: SfcObservation) {
  const scoreByRemark = { E: 4, G: 3, S: 2, NA: 1 };
  const ratedComponents = item.components.filter((component) => component.remark);
  const average = ratedComponents.length
    ? `${(
        ratedComponents.reduce(
          (sum, component) =>
            sum + scoreByRemark[component.remark as keyof typeof scoreByRemark],
          0,
        ) / ratedComponents.length
      ).toFixed(1)} / 4`
    : "Not rated";
  const components = item.components.length
    ? `<table><thead><tr><th>Observation component</th><th>Remark</th></tr></thead><tbody>${item.components
        .map((component) => `<tr><td>${escapeHtml(component.name)}</td><td class="rating">${escapeHtml(component.remark || "Not rated")}</td></tr>`)
        .join("")}</tbody></table>`
    : '<p class="empty">No components recorded.</p>';
  const body = `<div class="details">${detail("Date", item.date)}${detail("REC", item.recName)}${detail("Teacher", item.teacherName)}${detail("Class", item.className)}${detail("Theme", item.theme)}${detail("Topic", item.topic)}${detail("Average rating (E=4, G=3, S=2, NA=1)", average)}${detail("Observer", item.observerName)}${detail("Headteacher", item.headTeacherName)}</div>
    ${section("Observation components", components)}
    ${section("Overall comments", `<div class="comment">${escapeHtml(item.overallComments || "No comments recorded.")}</div>`)}
    <div class="signatures"><div class="signature">Observer signature</div><div class="signature">Headteacher signature</div></div>`;
  printReport(
    "SFC Observation",
    `${item.date} · ${item.className} · ${item.teacherName}`,
    body,
    observationFileName("SFC", item.className, `TH-${item.teacherName}`, `OB-${item.observerName}`),
  );
}

export function printClassroomObservationReport(item: ClassroomObservation) {
  const indicators = item.indicators.length
    ? `<table><thead><tr><th>Section and indicator</th><th>Rating</th></tr></thead><tbody>${item.indicators
        .map((indicator) => `<tr><td><strong>${escapeHtml(indicator.section)}</strong><br>${escapeHtml(indicator.name)}</td><td class="rating">${escapeHtml(indicator.rating ? `${indicator.rating} / 4` : "Not rated")}</td></tr>`)
        .join("")}</tbody></table>`
    : '<p class="empty">No indicators recorded.</p>';
  const body = `<div class="details">${detail("Date", item.date)}${detail("REC", item.recName)}${detail("Teacher", item.teacherName)}${detail("Class", item.className)}${detail("Theme", item.theme)}${detail("Topic", item.topic)}${detail("Duration", item.duration)}${detail("Observer", item.observerName)}</div>
    ${section("Observation indicators", indicators)}
    ${section("Strengths", `<div class="comment">${escapeHtml(item.strengths || "None recorded.")}</div>`)}
    ${section("Areas for improvement", `<div class="comment">${escapeHtml(item.areasForImprovement || "None recorded.")}</div>`)}
    ${section("Agreed action", `<div class="comment">${escapeHtml(item.agreedAction || "None recorded.")}</div>`)}
    <div class="signatures"><div class="signature">Observer signature</div><div class="signature">Teacher signature</div></div>`;
  printReport(
    "Classroom Observation",
    `${item.date} · ${item.className} · ${item.teacherName}`,
    body,
    observationFileName("ClassObservation", item.className, `TH-${item.teacherName}`, `OB-${item.observerName}`),
  );
}
