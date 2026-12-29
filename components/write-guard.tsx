'use client';

import Link from 'next/link';
import {useCurrentPerson} from '@/lib/use-current-person';

export function WriteGuard({children,backHref='/dashboard'}:{children:React.ReactNode;backHref?:string}){
 const {loading,canWrite}=useCurrentPerson();
 if(loading)return <div className="card p-6 text-center text-sm text-slate-500">Checking access...</div>;
 if(!canWrite)return <div className="card p-6 text-center"><h2 className="text-lg font-bold">Access required</h2><p className="mt-2 text-sm text-slate-500">You do not have access to create or edit this section.</p><Link href={backHref} className="btn-secondary mt-5">Go back</Link></div>;
 return children;
}
