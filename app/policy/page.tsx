import type {Metadata} from 'next';
import {BookOpen} from 'lucide-react';
import {PolicyViewer} from '@/components/policy-viewer';
import {AccountShell} from '@/components/account-shell';

export const metadata:Metadata={
 title:'REC Policy Manual 2024 | Al-Haq REC',
 description:'View the Al-Haq REC Policy Manual 2024.',
};

export default function PolicyPage(){
 return <AccountShell>
   <div className="mb-5 flex items-start gap-3"><div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-primary"><BookOpen size={22}/></div><div><p className="text-xs font-bold uppercase tracking-[.18em] text-primary">Official document</p><h1 className="mt-1 text-2xl font-bold sm:text-3xl">REC Policy Manual 2024</h1><p className="mt-1 text-sm text-slate-500">View-only access for signed-in REC account holders.</p></div></div>
   <section className="card overflow-hidden"><div className="border-b bg-slate-50 px-4 py-3 text-xs text-slate-500">Use Previous, Next, or the page selector to read the manual.</div><PolicyViewer/></section>
 </AccountShell>;
}
