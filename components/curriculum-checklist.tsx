"use client";

import {Check,ChevronDown,Plus,Search,Trash2,X} from "lucide-react";
import {useEffect,useMemo,useState} from "react";
import {CurriculumProgress} from "@/lib/data";
import {removeCurriculumTopic,saveCurriculumProgress,subscribeCurriculumProgress} from "@/lib/realtime-data";
import {useCurrentPerson} from "@/lib/use-current-person";

type CurriculumRow={row:number;group:string;startsGroup:boolean;topic:string;values:Record<string,string|undefined>};
type CurriculumClass={id:string;sheetName:string;title:string;groupLabel:string;topicLabel:string;rows:CurriculumRow[]};
type Fields={theme:string;topic:string;date:string;progress:""|"IP"|"C"};
type Stats={total:number;completed:number;inProgress:number;notStarted:number;percentage:number};

function classOrder(name:string){
 const fixed:Record<string,number>={IBTEDA:0,Nursery:1,"KG I":2,"KG II":3,"HRE II":100};
 const match=name.match(/^Class (\d+)$/);
 return match?10+Number(match[1]):(fixed[name]??90);
}

function Dashboard({title,stats}:{title:string;stats:Stats}){
 return <section className="card p-4">
  <div className="flex items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p><p className="mt-1 text-2xl font-bold text-primary">{stats.percentage}%</p></div><p className="text-xs text-slate-500">{stats.total} topics</p></div>
  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{width:`${stats.percentage}%`}}/></div>
  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
   <div className="rounded-lg bg-emerald-50 p-2"><p className="text-lg font-bold text-emerald-700">{stats.completed}</p><p className="text-[10px] text-emerald-700">Complete</p></div>
   <div className="rounded-lg bg-amber-50 p-2"><p className="text-lg font-bold text-amber-700">{stats.inProgress}</p><p className="text-[10px] text-amber-700">In Progress</p></div>
   <div className="rounded-lg bg-slate-50 p-2"><p className="text-lg font-bold text-slate-600">{stats.notStarted}</p><p className="text-[10px] text-slate-500">Not Started</p></div>
  </div>
 </section>;
}

export function CurriculumChecklist({classes}:{classes:CurriculumClass[]}){
 const ordered=useMemo(()=>[...classes].sort((a,b)=>classOrder(a.sheetName)-classOrder(b.sheetName)),[classes]);
 const [selectedId,setSelectedId]=useState(ordered[0]?.id||"");
 const [query,setQuery]=useState("");
 const [updates,setUpdates]=useState<Record<string,CurriculumProgress>>({});
 const [drafts,setDrafts]=useState<Record<string,Partial<Fields>>>({});
 const [saving,setSaving]=useState(""),[saved,setSaved]=useState(""),[removing,setRemoving]=useState(""),[error,setError]=useState("");
 const [addMode,setAddMode]=useState(""),[newTheme,setNewTheme]=useState(""),[newTopic,setNewTopic]=useState("");
 const [adding,setAdding]=useState(false);
 const {canEditCurriculum,canDeleteCurriculum,loading:permissionLoading}=useCurrentPerson();
 const selected=ordered.find(item=>item.id===selectedId)||ordered[0];

 useEffect(()=>subscribeCurriculumProgress(items=>setUpdates(Object.fromEntries(items.map(item=>[`${item.classId}:${item.row}`,item]))),setError),[]);
 if(!selected)return null;

 function rowsFor(curriculumClass:CurriculumClass){
  const imported=curriculumClass.rows.filter(row=>row.topic&&!updates[`${curriculumClass.id}:${row.row}`]?.deleted);
  const importedIds=new Set(imported.map(row=>row.row));
  const added=Object.values(updates).filter(item=>item.classId===curriculumClass.id&&item.topic&&!item.deleted&&!importedIds.has(item.row)).map<CurriculumRow>(item=>({row:item.row,group:item.theme,startsGroup:true,topic:item.topic,values:{}}));
  return [...imported,...added];
 }
 function fieldsFor(curriculumClass:CurriculumClass,row:CurriculumRow):Fields{
  const key=`${curriculumClass.id}:${row.row}`,stored=updates[key],draft=drafts[key];
  return {theme:draft?.theme??stored?.theme??row.group,topic:draft?.topic??stored?.topic??row.topic,date:draft?.date??stored?.date??"",progress:draft?.progress??stored?.progress??""};
 }
 const keyFor=(row:CurriculumRow)=>`${selected.id}:${row.row}`;
 const selectedFields=(row:CurriculumRow)=>fieldsFor(selected,row);
 function change(row:CurriculumRow,values:Partial<Fields>){const key=keyFor(row);setDrafts(current=>({...current,[key]:{...current[key],...values}}));setSaved("")}

 async function saveRow(row:CurriculumRow){
  const key=keyFor(row),fields=selectedFields(row);
  if(!fields.topic){setError("Topic is required before saving.");return}
  try{setSaving(key);setError("");await saveCurriculumProgress({classId:selected.id,row:row.row,...fields});setDrafts(current=>{const next={...current};delete next[key];return next});setSaved(key);window.setTimeout(()=>setSaved(value=>value===key?"":value),1800)}
  catch(reason){setError(reason instanceof Error?reason.message:"Unable to save topic.")}
  finally{setSaving("")}
 }
 async function removeTopic(row:CurriculumRow){
  const key=keyFor(row),fields=selectedFields(row);
  if(!window.confirm(`Remove “${fields.topic}” from ${fields.theme}?`))return;
  try{setRemoving(key);setError("");await removeCurriculumTopic({classId:selected.id,row:row.row,theme:fields.theme,topic:fields.topic});setDrafts(current=>{const next={...current};delete next[key];return next})}
  catch(reason){setError(reason instanceof Error?reason.message:"Unable to remove topic.")}
  finally{setRemoving("")}
 }
 async function addTopic(theme:string){
  const themeName=(addMode==="new-theme"?newTheme:theme).trim(),topicName=newTopic.trim();
  if(!themeName||!topicName){setError("Theme and topic are required.");return}
  try{setAdding(true);setError("");await saveCurriculumProgress({classId:selected.id,row:Date.now()*100+Math.floor(Math.random()*100),theme:themeName,topic:topicName,date:"",progress:""});setAddMode("");setNewTheme("");setNewTopic("")}
  catch(reason){setError(reason instanceof Error?reason.message:"Unable to add topic.")}
  finally{setAdding(false)}
 }
 function statsFor(list:CurriculumClass[]):Stats{
  const values=list.flatMap(item=>rowsFor(item).map(row=>fieldsFor(item,row).progress));
  const completed=values.filter(value=>value==="C").length,inProgress=values.filter(value=>value==="IP").length;
  return {total:values.length,completed,inProgress,notStarted:values.length-completed-inProgress,percentage:values.length?Math.round(completed/values.length*100):0};
 }
 const search=query.trim().toLowerCase();
 const rows=rowsFor(selected).filter(row=>{const fields=selectedFields(row);return !search||`${fields.theme} ${fields.topic}`.toLowerCase().includes(search)});
 const groups=Array.from(rows.reduce((map,row)=>{const theme=selectedFields(row).theme||"Untitled Theme";map.set(theme,[...(map.get(theme)||[]),row]);return map},new Map<string,CurriculumRow[]>()));
 const readOnly=!permissionLoading&&!canEditCurriculum;

 function progressEditor(row:CurriculumRow){
  const key=keyFor(row),fields=selectedFields(row);
  return <div className="flex gap-2"><select value={fields.progress} onChange={event=>change(row,{progress:event.target.value as Fields["progress"]})} disabled={readOnly} className="input min-w-0 flex-1 disabled:bg-slate-50"><option value="">Not started</option><option value="IP">IP · In Progress</option><option value="C">C · Complete</option></select>{!readOnly&&<button type="button" onClick={()=>void saveRow(row)} disabled={!drafts[key]||saving===key} className="btn-primary !px-3 disabled:opacity-40">{saved===key?<Check size={16}/>:saving===key?"...":"Save"}</button>}</div>;
 }
 function addForm(theme:string){
  const isNew=addMode==="new-theme";
  return <div className="grid gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 md:grid-cols-[1fr_1.5fr_auto]">
   {isNew?<input value={newTheme} onChange={event=>setNewTheme(event.target.value)} className="input" placeholder="New theme name" autoFocus/>:<div className="flex items-center text-sm font-semibold text-blue-900">{theme}</div>}
   <input value={newTopic} onChange={event=>setNewTopic(event.target.value)} className="input" placeholder={isNew?"First topic":"New topic"}/>
   <div className="flex gap-2"><button type="button" onClick={()=>void addTopic(theme)} disabled={adding} className="btn-primary">{adding?"Adding...":"Add"}</button><button type="button" onClick={()=>{setAddMode("");setNewTheme("");setNewTopic("")}} className="btn-secondary !px-3" aria-label="Cancel"><X size={16}/></button></div>
  </div>;
 }

 return <div className="space-y-4">
  <section className="card grid gap-3 p-4 md:grid-cols-[240px_1fr]"><label><span className="label">Class</span><select value={selected.id} onChange={event=>{setSelectedId(event.target.value);setQuery("");setAddMode("");setError("")}} className="input">{ordered.map(item=><option key={item.id} value={item.id}>{item.sheetName}</option>)}</select></label><label><span className="label">Search</span><span className="relative block"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input value={query} onChange={event=>setQuery(event.target.value)} className="input !pl-9" placeholder="Search theme or topic..."/></span></label></section>

  <section className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-950">{selected.title}</h2><p className="text-xs text-slate-500">Open a theme to view and update its topics.</p></div>{!readOnly&&<button type="button" onClick={()=>{setAddMode("new-theme");setNewTheme("");setNewTopic("")}} className="btn-primary"><Plus size={16}/>Add Theme</button>}</section>
  {addMode==="new-theme"&&addForm("")}
  <Dashboard title={`${selected.sheetName} Dashboard`} stats={statsFor([selected])}/>
  {readOnly&&<p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700">Academic access is required to view and edit this checklist.</p>}
  {error&&<p className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

  <section className="card overflow-hidden divide-y">
   {groups.map(([theme,themeRows])=>{
    const complete=themeRows.filter(row=>selectedFields(row).progress==="C").length;
    const inProgress=themeRows.filter(row=>selectedFields(row).progress==="IP").length;
    return <details key={`${theme}-${search?"search":"browse"}`} open={search?true:undefined} className="group">
     <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-white px-4 py-4 hover:bg-slate-50"><div><h3 className="font-bold text-slate-900">{theme}</h3><p className="mt-0.5 text-xs text-slate-500">{themeRows.length} topic{themeRows.length===1?"":"s"} · <span className="text-emerald-700">{complete} C</span> · <span className="text-amber-700">{inProgress} IP</span></p></div><ChevronDown size={18} className="shrink-0 text-slate-400 transition group-open:rotate-180"/></summary>
     <div className="border-t bg-slate-50/60 p-3">
      <div className="hidden grid-cols-[1fr_150px_230px_42px] gap-2 px-2 pb-2 text-[11px] font-bold uppercase tracking-wide text-slate-500 md:grid"><span>Name of Topic</span><span>Date</span><span>Progress</span><span className="sr-only">Actions</span></div>
      <div className="space-y-2">{themeRows.map(row=>{const key=keyFor(row),fields=selectedFields(row);return <article key={row.row} className="grid gap-2 rounded-xl border bg-white p-2 md:grid-cols-[1fr_150px_230px_42px] md:items-center"><label><span className="label md:hidden">Name of Topic</span><input value={fields.topic} onChange={event=>change(row,{topic:event.target.value})} disabled={readOnly} className="input disabled:bg-slate-50"/></label><label><span className="label md:hidden">Date</span><input type="month" value={fields.date} onChange={event=>change(row,{date:event.target.value})} disabled={readOnly} className="input disabled:bg-slate-50"/></label><div><span className="label md:hidden">Progress</span>{progressEditor(row)}</div>{canDeleteCurriculum&&<button type="button" onClick={()=>void removeTopic(row)} disabled={removing===key} className="flex h-10 w-full items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-40 md:w-10" aria-label={`Remove ${fields.topic}`} title="Remove topic"><Trash2 size={17}/><span className="ml-2 text-sm md:hidden">Remove topic</span></button>}</article>})}</div>
      {!readOnly&&(addMode===theme? <div className="mt-3">{addForm(theme)}</div>:<button type="button" onClick={()=>{setAddMode(theme);setNewTopic("")}} className="btn-secondary mt-3"><Plus size={15}/>Add Topic</button>)}
     </div>
    </details>;
   })}
   {!groups.length&&<p className="p-10 text-center text-sm text-slate-500">No matching topics found.</p>}
  </section>
 </div>;
}
