"use client";

import {CalendarDays,FileSpreadsheet,Printer} from "lucide-react";
import {Fragment,useEffect,useMemo,useState} from "react";
import {CurriculumProgress} from "@/lib/data";
import {CurriculumReportRow,downloadCurriculumWorkbook,printCurriculumOnePager,printMonthlyCurriculumOnePager,printOverallCurriculumOnePager,ThemeReportStats} from "@/lib/curriculum-report";
import {subscribeCurriculumProgress} from "@/lib/realtime-data";

type CurriculumRow={row:number;group:string;topic:string};
type CurriculumClass={id:string;sheetName:string;title:string;rows:CurriculumRow[]};
type Stats={total:number;completed:number;inProgress:number;notStarted:number;percentage:number};

function classOrder(name:string){const fixed:Record<string,number>={IBTEDA:0,Nursery:1,"KG I":2,"KG II":3,"HRE II":100};const match=name.match(/^Class (\d+)$/);return match?10+Number(match[1]):(fixed[name]??90)}
function statsFromRows(items:CurriculumReportRow[]):Stats{const completed=items.filter(item=>item.progress==="C").length,inProgress=items.filter(item=>item.progress==="IP").length;return {total:items.length,completed,inProgress,notStarted:items.length-completed-inProgress,percentage:items.length?Math.round(completed/items.length*100):0}}

function Summary({title,stats}:{title:string;stats:Stats}){
 return <section className="card p-4"><div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p><p className="mt-1 text-3xl font-bold text-primary">{stats.percentage}%</p></div><p className="text-xs text-slate-500">{stats.total} topics</p></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{width:`${stats.percentage}%`}}/></div><div className="mt-3 grid grid-cols-3 gap-2 text-center"><div className="rounded-lg bg-emerald-50 p-2"><strong className="block text-emerald-700">{stats.completed}</strong><span className="text-[10px] text-emerald-700">Complete</span></div><div className="rounded-lg bg-amber-50 p-2"><strong className="block text-amber-700">{stats.inProgress}</strong><span className="text-[10px] text-amber-700">In Progress</span></div><div className="rounded-lg bg-slate-50 p-2"><strong className="block text-slate-600">{stats.notStarted}</strong><span className="text-[10px] text-slate-500">Not Started</span></div></div></section>;
}

export function CurriculumReports({classes}:{classes:CurriculumClass[]}){
 const ordered=useMemo(()=>[...classes].sort((a,b)=>classOrder(a.sheetName)-classOrder(b.sheetName)),[classes]);
 const [selectedId,setSelectedId]=useState(ordered[0]?.id||"");
 const [updates,setUpdates]=useState<Record<string,CurriculumProgress>>({});
 const [month,setMonth]=useState(()=>new Date().toISOString().slice(0,7));
 const [exporting,setExporting]=useState(""),[error,setError]=useState("");
 const selected=ordered.find(item=>item.id===selectedId)||ordered[0];
 useEffect(()=>subscribeCurriculumProgress(items=>setUpdates(Object.fromEntries(items.map(item=>[`${item.classId}:${item.row}`,item]))),setError),[]);
 if(!selected)return null;

 function rowsFor(item:CurriculumClass):CurriculumReportRow[]{
  const imported=item.rows.filter(row=>row.topic&&!updates[`${item.id}:${row.row}`]?.deleted),importedIds=new Set(imported.map(row=>row.row));
  const base=imported.map(row=>{const saved=updates[`${item.id}:${row.row}`];return {className:item.sheetName,theme:saved?.theme??row.group,topic:saved?.topic??row.topic,date:saved?.date??"",progress:saved?.progress??""} satisfies CurriculumReportRow});
  const added=Object.values(updates).filter(saved=>saved.classId===item.id&&saved.topic&&!saved.deleted&&!importedIds.has(saved.row)).map(saved=>({className:item.sheetName,theme:saved.theme,topic:saved.topic,date:saved.date,progress:saved.progress} satisfies CurriculumReportRow));
  return [...base,...added];
 }
 const classRows=rowsFor(selected),overallRows=ordered.flatMap(rowsFor),monthlyRows=overallRows.filter(row=>row.date===month);
 const grouped=classRows.reduce((map,row)=>map.set(row.theme,[...(map.get(row.theme)||[]),row]),new Map<string,CurriculumReportRow[]>());
 const themes=Array.from(grouped,([theme,items]):ThemeReportStats=>{const stats=statsFromRows(items);return {theme,total:stats.total,completed:stats.completed,inProgress:stats.inProgress,percentage:stats.percentage}});

 async function exportReport(kind:"class"|"overall"|"monthly"){
  if(kind==="monthly"&&!month){setError("Select a month for the monthly report.");return}
  const rows=kind==="class"?classRows:kind==="overall"?overallRows:monthlyRows;
  const title=kind==="class"?`${selected.sheetName} Curriculum Report`:kind==="overall"?"Overall REC Curriculum Report":`Monthly Curriculum Report — ${month}`;
  try{setExporting(kind);setError("");await downloadCurriculumWorkbook(title,rows,statsFromRows(rows),title,kind==="overall"?ordered.map(item=>({className:item.sheetName,rows:rowsFor(item)})):undefined)}catch(reason){setError(reason instanceof Error?reason.message:"Unable to create Excel report.")}finally{setExporting("")}
 }
 function onePager(){try{setError("");printCurriculumOnePager(selected.sheetName,statsFromRows(classRows),statsFromRows(overallRows),themes,classRows)}catch(reason){setError(reason instanceof Error?reason.message:"Unable to open one-page report.")}}
 function overallOnePager(){try{setError("");printOverallCurriculumOnePager(statsFromRows(overallRows),ordered.map(item=>({className:item.sheetName,stats:statsFromRows(rowsFor(item))})),overallRows)}catch(reason){setError(reason instanceof Error?reason.message:"Unable to open one-page report.")}}
 function monthlyOnePager(){if(!month){setError("Select a month for the monthly report.");return}try{setError("");printMonthlyCurriculumOnePager(month,monthlyRows,statsFromRows(monthlyRows))}catch(reason){setError(reason instanceof Error?reason.message:"Unable to open one-page report.")}}

 return <div className="space-y-4">
  <section className="card grid gap-3 p-4 md:grid-cols-2"><label><span className="label">Class</span><select value={selected.id} onChange={event=>setSelectedId(event.target.value)} className="input">{ordered.map(item=><option key={item.id} value={item.id}>{item.sheetName}</option>)}</select></label><label><span className="label">Monthly report period</span><input type="month" value={month} onChange={event=>setMonth(event.target.value)} className="input"/></label></section>
  {error&&<p className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
  <div className="grid gap-3 lg:grid-cols-3"><Summary title={`${selected.sheetName} Progress`} stats={statsFromRows(classRows)}/><Summary title="Overall REC Progress" stats={statsFromRows(overallRows)}/><Summary title={month?`Monthly · ${month}`:"Monthly Progress"} stats={statsFromRows(monthlyRows)}/></div>
  <section className="card p-4"><h2 className="text-lg font-bold text-slate-950">Download Reports</h2><p className="mt-1 text-xs text-slate-500">Excel files include a summary sheet and a filterable curriculum detail sheet.</p><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-6"><button type="button" onClick={()=>void exportReport("class")} disabled={Boolean(exporting)} className="btn-secondary justify-start"><FileSpreadsheet size={17}/>{exporting==="class"?"Creating...":`${selected.sheetName} Excel`}</button><button type="button" onClick={()=>void exportReport("overall")} disabled={Boolean(exporting)} className="btn-secondary justify-start"><FileSpreadsheet size={17}/>{exporting==="overall"?"Creating...":"Overall REC Excel"}</button><button type="button" onClick={()=>void exportReport("monthly")} disabled={Boolean(exporting)||!month} className="btn-secondary justify-start"><CalendarDays size={17}/>{exporting==="monthly"?"Creating...":"Monthly Excel"}</button><button type="button" onClick={onePager} className="btn-secondary justify-start"><Printer size={17}/>Class One-Pager</button><button type="button" onClick={overallOnePager} className="btn-secondary justify-start"><Printer size={17}/>REC One-Pager</button><button type="button" onClick={monthlyOnePager} disabled={!month} className="btn-secondary justify-start"><Printer size={17}/>Monthly One-Pager</button></div></section>
  <section className="card overflow-hidden"><div className="border-b px-4 py-3"><h2 className="font-bold text-slate-950">{selected.sheetName} Theme Summary</h2></div><div className="overflow-hidden"><table className="w-full table-fixed text-sm sm:table-auto"><colgroup><col className="w-[44%] sm:w-auto"/><col className="w-[14%] sm:w-auto"/><col className="w-[14%] sm:w-auto"/><col className="w-[14%] sm:w-auto"/><col className="w-[14%] sm:w-auto"/></colgroup><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-2 py-3 text-left sm:px-4">Theme</th><th className="px-1 py-3 text-center sm:px-4"><span className="sm:hidden">Total</span><span className="hidden sm:inline">Topics</span></th><th className="px-1 py-3 text-center sm:px-4"><span className="sm:hidden">C</span><span className="hidden sm:inline">Complete</span></th><th className="px-1 py-3 text-center sm:px-4"><span className="sm:hidden">IP</span><span className="hidden sm:inline">In Progress</span></th><th className="px-1 py-3 text-center sm:px-4"><span className="sm:hidden">%</span><span className="hidden sm:inline">Progress</span></th></tr></thead><tbody className="divide-y">{themes.map(item=>{const progressTopics=(grouped.get(item.theme)||[]).filter(row=>row.progress==="C"||row.progress==="IP");return <Fragment key={item.theme}><tr><td className="break-words px-2 py-3 font-medium text-slate-900 sm:px-4">{item.theme}</td><td className="px-1 py-3 text-center sm:px-4">{item.total}</td><td className="px-1 py-3 text-center text-emerald-700 sm:px-4">{item.completed}</td><td className="px-1 py-3 text-center text-amber-700 sm:px-4">{item.inProgress}</td><td className="px-1 py-3 text-center font-semibold sm:px-4">{item.percentage}%</td></tr>{progressTopics.length>0&&<tr className="bg-slate-50/60"><td colSpan={5} className="px-2 py-3 sm:px-4"><div className="grid min-w-0 gap-2">{progressTopics.map((row,index)=><div key={`${row.topic}:${index}`} className={`min-w-0 break-words rounded-lg border px-2.5 py-1.5 text-xs ${row.progress==="C"?"border-emerald-200 bg-emerald-50 text-emerald-800":"border-amber-200 bg-amber-50 text-amber-800"}`}><strong>{row.topic}</strong> · {row.progress==="C"?"Complete":"In Progress"}{row.date?` · ${row.date}`:""}</div>)}</div></td></tr>}</Fragment>})}</tbody></table></div></section>
 </div>;
}
