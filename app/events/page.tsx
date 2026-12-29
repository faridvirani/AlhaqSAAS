'use client';

import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ListFilter,Search} from 'lucide-react';
import {AppShell} from '@/components/sidebar';
import {Empty,PageHeader} from '@/components/ui';
import {EventTableRow} from '@/components/event-list';
import {EventItem} from '@/lib/data';
import {subscribeEvents} from '@/lib/realtime-data';
import {useCurrentPerson} from '@/lib/use-current-person';

export default function Events(){
 const {canWrite}=useCurrentPerson();
 const [tab,setTab]=useState('Upcoming'),[q,setQ]=useState(''),[events,setEvents]=useState<EventItem[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>subscribeEvents(items=>{setEvents(items);setLoading(false)},message=>{setError(message);setLoading(false)}),[]);
 const data=events.filter(event=>(tab==='All'||event.status===tab||tab==='Today'&&event.status==='Ongoing')&&event.title.toLowerCase().includes(q.toLowerCase()));
 return <AppShell>
  <PageHeader title="All Events" subtitle="Browse, filter and manage institute events." action={canWrite?<Link className="btn-primary" href="/events/new">+ Create Event</Link>:undefined}/>
  <div className="card p-4 sm:p-5"><div className="flex flex-col gap-4"><div className="flex gap-1 overflow-auto rounded-xl bg-slate-50 p-1">{['Today','Upcoming','Completed','All'].map(item=><button key={item} onClick={()=>setTab(item)} className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-semibold ${tab===item?'bg-white text-primary shadow-sm':'text-slate-500'}`}>{item}</button>)}</div><div className="flex gap-2"><div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16}/><input value={q} onChange={event=>setQ(event.target.value)} className="input !pl-9" placeholder="Search events..."/></div><button className="btn-secondary"><ListFilter size={16}/><span className="hidden sm:inline">Filters</span></button></div>{error?<p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>:loading?<p className="py-10 text-center text-sm text-slate-400">Loading events...</p>:data.length?<div className="space-y-2">{data.map(event=><EventTableRow event={event} key={event.id}/>)}</div>:<Empty text="No events found."/>}</div></div>
 </AppShell>;
}
