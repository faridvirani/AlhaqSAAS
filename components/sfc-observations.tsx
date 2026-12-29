"use client";

import {ClipboardCheck, Download, Eye, Pencil, Plus, Trash2, X} from "lucide-react";
import {useEffect, useMemo, useState} from "react";
import {CurriculumProgress, HrRecord, ObservationComponent, ObservationRemark, SfcObservation} from "@/lib/data";
import {deleteSfcObservation, saveSfcObservation, subscribeCurriculumProgress, subscribeStaffDirectory, subscribeSfcObservations, updateSfcObservation} from "@/lib/realtime-data";
import {useCurrentPerson} from "@/lib/use-current-person";
import {downloadCsv} from "@/lib/csv-download";
import {printSfcObservationReport} from "@/lib/observation-report";
import {Badge, Empty} from "./ui";

type CurriculumRow={row:number;group:string;topic:string};
type CurriculumClass={id:string;sheetName:string;rows:CurriculumRow[]};
type FormState={date:string;recName:string;teacherName:string;classId:string;theme:string;topic:string;overallComments:string;observerName:string;headTeacherName:string};

const standardComponents=[
 "Teacher's linguistic and communication skills",
 "Application of content knowledge within and across curriculum areas",
 "Application of a range of teaching strategies",
 "Classroom management",
 "Student engagement in individual and group learning activities",
 "Constructive management of learner behaviour using positive, non-violent discipline",
 "Planning and implementation of teaching and learning to meet curriculum requirements",
 "Selection and use of appropriate teaching and learning resources",
 "Use of formative and summative assessment strategies consistent with curriculum requirements",
];
const remarkOptions:[ObservationRemark,string][]=[["","Select remarks"],["E","Excellent"],["G","Good"],["S","Satisfactory"],["NA","Needs Attention"]];
const today=()=>new Date().toLocaleDateString("en-CA");
const emptyForm=(classId=""):FormState=>({date:today(),recName:"AL-HAQ",teacherName:"",classId,theme:"",topic:"",overallComments:"",observerName:"",headTeacherName:""});

function RemarkSelect({value,onChange}:{value:ObservationRemark;onChange:(value:ObservationRemark)=>void}){
 return <select className="input" value={value} onChange={event=>onChange(event.target.value as ObservationRemark)}>{remarkOptions.map(([key,label])=><option key={key||"empty"} value={key}>{key?`${key} - ${label}`:label}</option>)}</select>;
}

export function SfcObservations({classes}:{classes:CurriculumClass[]}){
 const [view,setView]=useState<"list"|"form">("list"),[updates,setUpdates]=useState<Record<string,CurriculumProgress>>({}),[observations,setObservations]=useState<SfcObservation[]>([]),[selected,setSelected]=useState<SfcObservation|null>(null);
 const [form,setForm]=useState<FormState>(()=>emptyForm(classes[0]?.id||"")),[editingId,setEditingId]=useState<string|null>(null);
 const [manualTheme,setManualTheme]=useState(false),[manualTopic,setManualTopic]=useState(false);
 const [components,setComponents]=useState<ObservationComponent[]>(()=>standardComponents.map(name=>({name,remark:""})));
 const [customComponents,setCustomComponents]=useState<ObservationComponent[]>([]),[saving,setSaving]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[success,setSuccess]=useState("");
 const [hrRecords,setHrRecords]=useState<HrRecord[]>([]);
 const {canWrite,loading:permissionLoading}=useCurrentPerson();

 function downloadObservations(){
  downloadCsv(`REC-SFC-Observations-${new Date().toISOString().slice(0,10)}.csv`,[
   "Date","REC","Teacher","Class","Theme","Topic","Observer","Headteacher","Overall Comments","Components",
  ],observations.map(item=>[
   item.date,item.recName,item.teacherName,item.className,item.theme,item.topic,item.observerName,item.headTeacherName,item.overallComments,
   item.components.map(component=>`${component.name}: ${component.remark}`).join(" | "),
  ]));
 }

 function downloadObservation(item:SfcObservation){
  try{setError("");printSfcObservationReport(item)}
  catch(reason){setError(reason instanceof Error?reason.message:"Unable to create the PDF report.")}
 }

 useEffect(()=>subscribeCurriculumProgress(items=>setUpdates(Object.fromEntries(items.map(item=>[`${item.classId}:${item.row}`,item]))),setError),[]);
 useEffect(()=>subscribeSfcObservations(items=>{setObservations(items);setLoading(false)},message=>{setError(message);setLoading(false)}),[]);
 useEffect(()=>subscribeStaffDirectory(setHrRecords,setError),[]);

 const selectedClass=classes.find(item=>item.id===form.classId);
 const curriculumRows=useMemo(()=>{
  if(!selectedClass)return [];
  const imported=selectedClass.rows.filter(row=>row.topic&&!updates[`${selectedClass.id}:${row.row}`]?.deleted).map(row=>{const update=updates[`${selectedClass.id}:${row.row}`];return {row:row.row,theme:update?.theme||row.group,topic:update?.topic||row.topic}});
  const importedIds=new Set(imported.map(row=>row.row));
  const added=Object.values(updates).filter(item=>item.classId===selectedClass.id&&item.topic&&!item.deleted&&!importedIds.has(item.row)).map(item=>({row:item.row,theme:item.theme,topic:item.topic}));
  return [...imported,...added];
 },[selectedClass,updates]);
 const themes=useMemo(()=>Array.from(new Set(curriculumRows.map(row=>row.theme).filter(Boolean))).sort((a,b)=>a.localeCompare(b)),[curriculumRows]);
 const topics=useMemo(()=>Array.from(new Set(curriculumRows.filter(row=>row.theme===form.theme).map(row=>row.topic).filter(Boolean))),[curriculumRows,form.theme]);
 const teachers=useMemo(()=>hrRecords.filter(record=>record.category?.split(",").map(category=>category.trim().toLowerCase()).some(category=>["teacher","management"].includes(category))).map(record=>({id:record.id,name:[record.firstName,record.surname].filter(Boolean).join(" ")})).filter(teacher=>teacher.name).sort((a,b)=>a.name.localeCompare(b.name)),[hrRecords]);

 function setField<K extends keyof FormState>(key:K,value:FormState[K]){setForm(current=>({...current,[key]:value}));setError("");setSuccess("")}
 function reset(){setForm(emptyForm(classes[0]?.id||""));setEditingId(null);setManualTheme(false);setManualTopic(false);setComponents(standardComponents.map(name=>({name,remark:""})));setCustomComponents([])}
 function openEdit(item:SfcObservation){const classItem=classes.find(candidate=>candidate.sheetName===item.className);const standard=item.components.filter(component=>standardComponents.includes(component.name));setEditingId(item.id);setForm({date:item.date,recName:item.recName,teacherName:item.teacherName,classId:classItem?.id||"",theme:item.theme,topic:item.topic,overallComments:item.overallComments,observerName:item.observerName,headTeacherName:item.headTeacherName});setComponents(standardComponents.map(name=>standard.find(component=>component.name===name)||{name,remark:""}));setCustomComponents(item.components.filter(component=>!standardComponents.includes(component.name)));setManualTheme(!classItem||!curriculumRows.some(row=>row.theme===item.theme));setManualTopic(!classItem||!curriculumRows.some(row=>row.theme===item.theme&&row.topic===item.topic));setView("form");setError("");setSuccess("")}
 async function remove(item:SfcObservation){if(!canWrite||!window.confirm("Delete this SFC observation?"))return;try{setError("");await deleteSfcObservation(item.id);if(selected?.id===item.id)setSelected(null)}catch(reason){setError(reason instanceof Error?reason.message:"Unable to delete observation.")}}
 function changeComponent(index:number,value:ObservationRemark,custom=false){const setter=custom?setCustomComponents:setComponents;setter(current=>current.map((item,itemIndex)=>itemIndex===index?{...item,remark:value}:item))}
 async function submit(event:React.FormEvent){
  event.preventDefault();
  const classItem=classes.find(item=>item.id===form.classId);
  if(!form.date||!form.teacherName.trim()||!classItem||!form.theme.trim()||!form.topic.trim()||!form.observerName.trim()){setError("Date, teacher, class, theme, topic, and observer are required.");return}
  const validCustom=customComponents.filter(item=>item.name.trim());
  const combined=[...components,...validCustom];
  if(combined.some(item=>!item.remark)){setError("Please select remarks for every observation component.");return}
  try{
   setSaving(true);setError("");
   const data={...form,teacherName:form.teacherName.trim(),theme:form.theme.trim(),topic:form.topic.trim(),overallComments:form.overallComments.trim(),observerName:form.observerName.trim(),headTeacherName:form.headTeacherName.trim(),recName:form.recName.trim()||"AL-HAQ",className:classItem.sheetName,components:combined.map(item=>({...item,name:item.name.trim()}))};
   if(editingId) await updateSfcObservation(editingId,data); else await saveSfcObservation(data);
   reset();setSuccess(editingId?"SFC observation updated successfully.":"SFC observation saved successfully.");setView("list");
  }catch(reason){setError(reason instanceof Error?reason.message:"Unable to save observation.")}
  finally{setSaving(false)}
 }

 return <div className="space-y-4">
  <div className="flex flex-wrap gap-2"><button type="button" onClick={()=>setView("list")} className={view==="list"?"btn-primary":"btn-secondary"}>Observation List</button>{view==="list"&&<button type="button" onClick={downloadObservations} disabled={loading||observations.length===0} className="btn-secondary disabled:opacity-50"><Download size={16}/>Download Observations</button>}{!permissionLoading&&canWrite&&<button type="button" onClick={()=>{setView("form");setSuccess("")}} className={view==="form"?"btn-primary":"btn-secondary"}><Plus size={16}/>New SFC Observation</button>}</div>
  {error&&<p className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
  {success&&<p className="rounded-xl border border-emerald-100 bg-emerald-50 p-3 text-sm text-emerald-700">{success}</p>}

  {view==="list"?<section className="card overflow-hidden">
   <div className="border-b px-4 py-3"><h2 className="font-bold text-slate-900">SFC Observation List</h2><p className="text-xs text-slate-500">All saved class observations</p></div>
   {loading?<p className="p-8 text-center text-sm text-slate-500">Loading observations...</p>:observations.length===0?<Empty text="No SFC observations have been saved yet."/>:<div className="hidden overflow-x-auto sm:block"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Teacher</th><th className="px-4 py-3">Class</th><th className="px-4 py-3">Theme & Topic</th><th className="px-4 py-3">Observer</th><th className="px-4 py-3">Remarks</th><th className="px-4 py-3"></th></tr></thead><tbody className="divide-y">{observations.map(item=>{const counts=Object.fromEntries(["E","G","S","NA"].map(mark=>[mark,item.components.filter(component=>component.remark===mark).length]));const scoreByRemark={E:4,G:3,S:2,NA:1};const rated=item.components.filter(component=>component.remark);const average=rated.length?rated.reduce((sum,component)=>sum+scoreByRemark[component.remark as keyof typeof scoreByRemark],0)/rated.length:null;return <tr key={item.id} className="hover:bg-slate-50"><td className="whitespace-nowrap px-4 py-3">{item.date}</td><td className="px-4 py-3 font-semibold">{item.teacherName}</td><td className="px-4 py-3">{item.className}</td><td className="max-w-xs px-4 py-3"><p className="font-medium">{item.theme}</p><p className="truncate text-xs text-slate-500">{item.topic}</p></td><td className="px-4 py-3">{item.observerName}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-1"><Badge tone="green">E {counts.E}</Badge><Badge tone="blue">G {counts.G}</Badge><Badge tone="amber">S {counts.S}</Badge><Badge tone="rose">NA {counts.NA}</Badge><Badge tone="blue">Avg {average===null?"—":`${average.toFixed(1)}/4`}</Badge></div></td><td className="px-4 py-3"><div className="flex gap-1"><button type="button" onClick={()=>setSelected(item)} className="btn-secondary !px-3" aria-label="View observation" title="View observation"><Eye size={15}/></button><button type="button" onClick={()=>downloadObservation(item)} className="btn-secondary !px-3" aria-label="Download observation PDF" title="Download observation PDF"><Download size={15}/></button>{canWrite&&<><button type="button" onClick={()=>openEdit(item)} className="btn-secondary !px-3" aria-label="Edit observation" title="Edit observation"><Pencil size={15}/></button><button type="button" onClick={()=>void remove(item)} className="btn-secondary !px-3 text-rose-600" aria-label="Delete observation" title="Delete observation"><Trash2 size={15}/></button></>}</div></td></tr>})}</tbody></table></div>}
   {!loading&&observations.length>0&&<div className="divide-y sm:hidden">{observations.map(item=>{const counts=Object.fromEntries(["E","G","S","NA"].map(mark=>[mark,item.components.filter(component=>component.remark===mark).length]));const scoreByRemark={E:4,G:3,S:2,NA:1};const rated=item.components.filter(component=>component.remark);const average=rated.length?rated.reduce((sum,component)=>sum+scoreByRemark[component.remark as keyof typeof scoreByRemark],0)/rated.length:null;return <article key={`mobile-${item.id}`} className="space-y-3 border-b p-4 last:border-b-0"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-words font-semibold text-slate-900">{item.teacherName}</p><p className="mt-0.5 text-xs text-slate-500">{item.date} · Class {item.className}</p></div><p className="max-w-[45%] break-words text-right text-xs font-medium text-slate-700">{item.observerName}</p></div><div className="min-w-0"><p className="break-words text-sm font-medium text-slate-900">{item.theme}</p><p className="break-words text-xs text-slate-500">{item.topic}</p></div><div className="flex flex-wrap gap-1"><Badge tone="green">E {counts.E}</Badge><Badge tone="blue">G {counts.G}</Badge><Badge tone="amber">S {counts.S}</Badge><Badge tone="rose">NA {counts.NA}</Badge><Badge tone="blue">Avg {average===null?"—":`${average.toFixed(1)}/4`}</Badge></div><div className="flex flex-wrap gap-2"><button type="button" onClick={()=>setSelected(item)} className="btn-secondary !px-3" aria-label="View observation" title="View observation"><Eye size={15}/></button><button type="button" onClick={()=>downloadObservation(item)} className="btn-secondary !px-3" aria-label="Download observation PDF" title="Download observation PDF"><Download size={15}/></button>{canWrite&&<><button type="button" onClick={()=>openEdit(item)} className="btn-secondary !px-3" aria-label="Edit observation" title="Edit observation"><Pencil size={15}/></button><button type="button" onClick={()=>void remove(item)} className="btn-secondary !px-3 text-rose-600" aria-label="Delete observation" title="Delete observation"><Trash2 size={15}/></button></>}</div></article>})}</div>}
  </section>:<form onSubmit={submit} className="space-y-4">
   <section className="card p-4 sm:p-5"><div className="mb-4 flex items-center gap-2"><ClipboardCheck className="text-primary" size={20}/><div><h2 className="font-bold">SFC Class Observation Tool</h2><p className="text-xs text-slate-500">E = Excellent, G = Good, S = Satisfactory, NA = Needs Attention</p></div></div>
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3"><label><span className="label">Date *</span><input type="date" className="input" value={form.date} onChange={event=>setField("date",event.target.value)}/></label><label><span className="label">REC</span><input className="input" value={form.recName} onChange={event=>setField("recName",event.target.value)}/></label><label><span className="label">Teacher&apos;s Name *</span><select className="input" value={form.teacherName} onChange={event=>setField("teacherName",event.target.value)}><option value="">Select teacher</option>{teachers.map(teacher=><option key={teacher.id} value={teacher.name}>{teacher.name}</option>)}</select></label>
     <label><span className="label">Class *</span><select className="input" value={form.classId} onChange={event=>{setForm(current=>({...current,classId:event.target.value,theme:"",topic:""}));setManualTheme(false);setManualTopic(false)}}><option value="">Select class</option>{classes.map(item=><option key={item.id} value={item.id}>{item.sheetName}</option>)}</select></label>
     <label><span className="label">Theme *</span>{manualTheme?<span className="flex gap-2"><input autoFocus className="input" value={form.theme} onChange={event=>setField("theme",event.target.value)} placeholder="Enter theme manually"/><button type="button" onClick={()=>{setManualTheme(false);setField("theme","");setField("topic","")}} className="btn-secondary !px-3"><X size={16}/></button></span>:<select className="input" value={form.theme} disabled={!form.classId} onChange={event=>{if(event.target.value==="__manual__"){setManualTheme(true);setManualTopic(true);setField("theme","");setField("topic","")}else{setField("theme",event.target.value);setField("topic","");setManualTopic(false)}}}><option value="">Select theme</option>{themes.map(theme=><option key={theme} value={theme}>{theme}</option>)}<option value="__manual__">+ Enter theme manually</option></select>}</label>
     <label><span className="label">Topic *</span>{manualTopic?<span className="flex gap-2"><input autoFocus className="input" value={form.topic} onChange={event=>setField("topic",event.target.value)} placeholder="Enter topic manually"/>{!manualTheme&&<button type="button" onClick={()=>{setManualTopic(false);setField("topic","")}} className="btn-secondary !px-3"><X size={16}/></button>}</span>:<select className="input" value={form.topic} disabled={!form.theme} onChange={event=>{if(event.target.value==="__manual__"){setManualTopic(true);setField("topic","")}else setField("topic",event.target.value)}}><option value="">Select topic</option>{topics.map(topic=><option key={topic} value={topic}>{topic}</option>)}<option value="__manual__">+ Enter topic manually</option></select>}</label>
    </div><p className="mt-3 text-xs text-slate-500">Manual themes and topics are saved only in this observation and are not added to the Curriculum Checklist.</p>
   </section>
   <section className="card overflow-hidden"><div className="border-b px-4 py-3"><h2 className="font-bold">Observation Components</h2></div><div className="divide-y">{components.map((item,index)=><div key={item.name} className="grid gap-2 px-4 py-3 md:grid-cols-[1fr_230px] md:items-center"><p className="text-sm font-medium"><span className="mr-2 text-slate-400">{index+1}.</span>{item.name}</p><RemarkSelect value={item.remark} onChange={value=>changeComponent(index,value)}/></div>)}{customComponents.map((item,index)=><div key={`custom-${index}`} className="grid gap-2 px-4 py-3 md:grid-cols-[1fr_230px_42px] md:items-center"><input className="input" value={item.name} onChange={event=>setCustomComponents(current=>current.map((component,itemIndex)=>itemIndex===index?{...component,name:event.target.value}:component))} placeholder="Additional component"/><RemarkSelect value={item.remark} onChange={value=>changeComponent(index,value,true)}/><button type="button" className="grid h-10 place-items-center rounded-lg text-rose-600 hover:bg-rose-50" onClick={()=>setCustomComponents(current=>current.filter((_,itemIndex)=>itemIndex!==index))}><X size={17}/></button></div>)}</div><div className="border-t bg-slate-50 p-3"><button type="button" className="btn-secondary" onClick={()=>setCustomComponents(current=>[...current,{name:"",remark:""}])}><Plus size={15}/>Add Component</button></div></section>
   <section className="card grid gap-4 p-4 sm:p-5"><label><span className="label">Overall Comments (observations, improvement areas and suggestions)</span><textarea className="input min-h-28" value={form.overallComments} onChange={event=>setField("overallComments",event.target.value)} placeholder="Add overall comments..."/></label><div className="grid gap-3 md:grid-cols-2"><label><span className="label">Observer Name *</span><input className="input" value={form.observerName} onChange={event=>setField("observerName",event.target.value)}/></label><label><span className="label">Headteacher Name</span><input className="input" value={form.headTeacherName} onChange={event=>setField("headTeacherName",event.target.value)}/></label></div><div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={()=>setView("list")}>Cancel</button><button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">{saving?"Saving...":"Save Observation"}</button></div></section>
  </form>}
  {selected&&canWrite&&<div className="fixed bottom-6 right-6 z-[90] flex gap-2 rounded-xl bg-white p-2 shadow-xl"><button type="button" onClick={()=>{openEdit(selected);setSelected(null)}} className="btn-secondary"><Pencil size={15}/> Edit</button><button type="button" onClick={()=>void remove(selected)} className="btn-secondary text-rose-600"><Trash2 size={15}/> Delete</button></div>}

  {selected&&<div className="fixed inset-0 z-[70] grid place-items-center bg-slate-950/50 p-4" onMouseDown={event=>{if(event.target===event.currentTarget)setSelected(null)}}><article className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"><header className="sticky top-0 flex items-start justify-between border-b bg-white p-4"><div><h2 className="font-bold text-slate-950">SFC Observation</h2><p className="text-xs text-slate-500">{selected.date} · {selected.className} · {selected.teacherName}</p></div><button type="button" onClick={()=>setSelected(null)} className="rounded-lg p-2 hover:bg-slate-100"><X size={18}/></button></header><div className="space-y-4 p-4"><div className="grid gap-3 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-2"><p><b>REC:</b> {selected.recName}</p><p><b>Observer:</b> {selected.observerName}</p><p><b>Theme:</b> {selected.theme}</p><p><b>Topic:</b> {selected.topic}</p></div><div className="overflow-hidden rounded-xl border"><div className="divide-y">{selected.components.map((component,index)=><div key={`${component.name}-${index}`} className="grid grid-cols-[1fr_auto] gap-3 p-3 text-sm"><span>{index+1}. {component.name}</span><Badge tone={component.remark==="E"?"green":component.remark==="NA"?"rose":component.remark==="S"?"amber":"blue"}>{component.remark}</Badge></div>)}</div></div>{selected.overallComments&&<div><h3 className="text-sm font-bold">Overall Comments</h3><p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{selected.overallComments}</p></div>}<p className="text-sm"><b>Headteacher:</b> {selected.headTeacherName||"Not recorded"}</p></div></article></div>}
 </div>;
}
