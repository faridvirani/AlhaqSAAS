'use client';

import {useState} from 'react';
import {UserRound} from 'lucide-react';
import {AppShell} from '@/components/sidebar';
import {PageHeader} from '@/components/ui';
import {useCurrentPerson} from '@/lib/use-current-person';

export default function Profile(){
 const [tab,setTab]=useState('Profile');
 const {person,loading,canWrite}=useCurrentPerson();
 const readOnly=!loading&&!canWrite;
 const fields=[['Full Name',person?.name||''],['Email',person?.email||''],['Phone',''],['Position',person?.position||''],['Short Code',person?.code||'']];
 return <AppShell>
  <PageHeader title="My Profile" subtitle="Manage your details and account preferences."/>
  <div className="card overflow-hidden"><div className="bg-navy p-6 text-white"><div className="flex items-center gap-4"><div className="grid h-12 w-12 place-items-center rounded-full bg-white/10"><UserRound/></div><div><h2 className="text-xl font-bold">{person?.name||'Account'}</h2><p className="mt-1 text-xs text-blue-200">{person?.position||'REC Member'}</p></div></div></div><div className="flex overflow-auto border-b px-4">{['Profile','Notification Settings'].map(item=><button onClick={()=>setTab(item)} className={`whitespace-nowrap border-b-2 px-5 py-4 text-sm font-semibold ${tab===item?'border-primary text-primary':'border-transparent text-slate-500'}`} key={item}>{item}</button>)}</div><div className="max-w-3xl p-6">{tab==='Profile'?<><div className="grid gap-4 sm:grid-cols-2">{fields.map(([label,value])=><label key={label}><span className="label">{label}</span><input className="input disabled:bg-slate-50 disabled:text-slate-500" defaultValue={value} disabled={readOnly||label==='Email'}/></label>)}</div>{readOnly?<p className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700">Profile editing is unavailable.</p>:<button className="btn-primary mt-4" disabled={loading}>Save Profile</button>}</>:<p className="text-sm text-slate-500">No notification preferences configured.</p>}</div></div>
 </AppShell>;
}
