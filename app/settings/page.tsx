'use client';

import {AppShell} from '@/components/sidebar';
import {PageHeader} from '@/components/ui';
import {useCurrentPerson} from '@/lib/use-current-person';
import Link from 'next/link';
import { ArrowRight, Database } from 'lucide-react';

export default function Settings(){
 const {loading,canWrite}=useCurrentPerson();
 const readOnly=!loading&&!canWrite;
 return <AppShell>
  <PageHeader title="Settings" subtitle="Configure institute preferences."/>
  {readOnly&&<p className="mb-4 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700">View-only mode: settings cannot be changed.</p>}
  <div className="mb-4 grid gap-4 lg:grid-cols-2">
   <Link href="/settings/lead-data" className="card flex items-center justify-between gap-4 p-5 transition hover:border-primary hover:shadow-sm">
    <div className="flex items-center gap-3">
     <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-primary"><Database size={20}/></span>
     <span><span className="block font-bold">Lead Data Settings</span><span className="mt-1 block text-sm text-slate-500">REC classes, qualifications, age criteria, and portfolio lists</span></span>
    </div>
    <ArrowRight size={18} className="shrink-0 text-slate-400"/>
   </Link>
  </div>
  <div className="card max-w-3xl space-y-4 p-6">{['Public event page','Event assignment notifications','Weekly activity digest'].map(item=><label className="flex items-center justify-between rounded-xl border p-4 text-sm font-semibold" key={item}>{item}<input type="checkbox" defaultChecked disabled={readOnly}/></label>)}<button disabled={readOnly||loading} className="btn-primary disabled:cursor-not-allowed disabled:opacity-50">Save Settings</button></div>
 </AppShell>;
}
