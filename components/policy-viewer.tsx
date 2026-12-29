'use client';

import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {getPrivateStorageObjectUrl} from '@/lib/secure-storage';

const policyPath='policy-documents/REC Policy Manual 2024.pdf';

function PageControls({page,total,onChange}:{page:number;total:number;onChange:(page:number)=>void}){
 return <div className="flex flex-wrap items-center justify-center gap-3">
  <button onClick={()=>onChange(page-1)} disabled={page<=1} className="btn-secondary disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft size={16}/>Previous</button>
  <label className="flex items-center gap-2 text-sm font-semibold text-slate-600"><span>Page</span><select value={page} onChange={event=>onChange(Number(event.target.value))} className="rounded-lg border border-slate-200 bg-white px-3 py-2 outline-none focus:border-primary">{Array.from({length:total},(_,index)=><option key={index+1} value={index+1}>{index+1}</option>)}</select><span>of {total}</span></label>
  <button onClick={()=>onChange(page+1)} disabled={page>=total} className="btn-primary disabled:cursor-not-allowed disabled:opacity-40">Next<ChevronRight size={16}/></button>
 </div>;
}

export function PolicyViewer(){
 const viewerRef=useRef<HTMLDivElement>(null),canvasRef=useRef<HTMLCanvasElement>(null);
 const [document,setDocument]=useState<PDFDocumentProxy|null>(null),[page,setPage]=useState(1),[loadingPage,setLoadingPage]=useState(false),[error,setError]=useState('');

 useEffect(()=>{
  let active=true,pdf:PDFDocumentProxy|undefined;
  void (async()=>{
   let objectUrl='';
   try{
    objectUrl=await getPrivateStorageObjectUrl(policyPath);
    if(!objectUrl)throw new Error('Sign in with an REC account to view the policy manual.');
    const response=await fetch(objectUrl);
    if(!response.ok)throw new Error(`Unable to load policy (${response.status}).`);
    const data=await response.arrayBuffer();
    const pdfjs=await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs';
    const loaded=await pdfjs.getDocument({data}).promise;
    pdf=loaded;
    if(active)setDocument(loaded);
   }catch(reason){
    if(active)setError(reason instanceof Error?reason.message:'Unable to display the policy manual.');
   }finally{
    if(objectUrl)URL.revokeObjectURL(objectUrl);
   }
  })();
  return()=>{active=false;void pdf?.destroy()};
 },[]);

 useEffect(()=>{
  if(!document||!canvasRef.current)return;
  let cancelled=false,renderTask:{cancel:()=>void;promise:Promise<unknown>}|undefined;
  setLoadingPage(true);
  setError('');
  void document.getPage(page).then(pdfPage=>{
   if(cancelled||!canvasRef.current)return;
   const viewport=pdfPage.getViewport({scale:1.6}),canvas=canvasRef.current,context=canvas.getContext('2d',{alpha:false});
   if(!context)throw new Error('Canvas is not supported by this browser.');
   canvas.width=Math.floor(viewport.width);
   canvas.height=Math.floor(viewport.height);
   renderTask=pdfPage.render({canvasContext:context,viewport});
   return renderTask.promise;
  }).then(()=>{if(!cancelled)setLoadingPage(false)}).catch(reason=>{
   if(!cancelled&&reason?.name!=='RenderingCancelledException'){setError('This page could not be displayed.');setLoadingPage(false)}
  });
  return()=>{cancelled=true;renderTask?.cancel()};
 },[document,page]);

 function changePage(nextPage:number){
  if(!document)return;
  const safePage=Math.min(document.numPages,Math.max(1,nextPage));
  if(safePage===page)return;
  setPage(safePage);
  window.requestAnimationFrame(()=>viewerRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));
 }

 if(error&&!document)return <div className="rounded-xl bg-rose-50 p-6 text-center text-sm text-rose-700">{error}</div>;
 if(!document)return <div className="grid min-h-[60vh] place-items-center"><div className="text-center"><div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-blue-200 border-t-primary"/><p className="mt-3 text-sm text-slate-500">Loading policy pages...</p></div></div>;
 return <div ref={viewerRef} className="scroll-mt-3 bg-slate-200 p-3 sm:p-6">
  <div className="sticky top-0 z-10 -mx-3 -mt-3 mb-5 border-b border-slate-300 bg-white/95 p-3 shadow-sm backdrop-blur sm:-mx-6 sm:-mt-6"><PageControls page={page} total={document.numPages} onChange={changePage}/></div>
  <article className="mx-auto w-full max-w-[980px]"><div className="relative grid min-h-[420px] place-items-center overflow-hidden rounded-lg bg-white shadow-lg ring-1 ring-slate-200"><canvas ref={canvasRef} className="block h-auto w-full"/>{loadingPage&&<div className="absolute inset-0 grid place-items-center bg-white/75"><div className="text-center"><div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-blue-200 border-t-primary"/><p className="mt-2 text-xs text-slate-500">Loading page {page}...</p></div></div>}{error&&<p className="absolute inset-0 grid place-items-center bg-rose-50 p-6 text-sm text-rose-700">{error}</p>}</div></article>
  <div className="mt-5"><PageControls page={page} total={document.numPages} onChange={changePage}/></div>
 </div>;
}
