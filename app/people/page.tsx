'use client';

import {FormEvent,useEffect,useState} from 'react';
import Link from 'next/link';
import {Eye,KeyRound,Pencil,Search,Trash2,X} from 'lucide-react';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {firebaseApp} from '@/lib/firebase';
import {AppShell} from '@/components/sidebar';
import {Avatar,Empty,PageHeader} from '@/components/ui';
import {Person} from '@/lib/data';
import {deletePersonRole,subscribePeople,updatePersonRole} from '@/lib/realtime-data';
import {useCurrentPerson} from '@/lib/use-current-person';
import {AccessRightsFields,accessRightsFromForm} from '@/components/access-rights-fields';

export default function People(){
 const [tab,setTab]=useState('All People'),[q,setQ]=useState(''),[people,setPeople]=useState<Person[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[actionError,setActionError]=useState(''),[editing,setEditing]=useState<Person|null>(null),[deleting,setDeleting]=useState<Person|null>(null),[passwordTarget,setPasswordTarget]=useState<Person|null>(null),[newPassword,setNewPassword]=useState(''),[busy,setBusy]=useState(false);
 const {person:currentPerson,loading:permissionLoading}=useCurrentPerson();
 const canManage=Boolean(!permissionLoading&&currentPerson?.lead);
 useEffect(()=>subscribePeople(items=>{setPeople(items);setLoading(false)},message=>{setError(message);setLoading(false)}),[]);
 const filtered=people.filter(person=>(person.name+person.position+person.code).toLowerCase().includes(q.toLowerCase()));

 async function saveRole(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!editing||!canManage)return;
  const form=new FormData(event.currentTarget),lead=form.get('lead')==='on';
  if(lead&&form.get('access-all-read-only')==='on'){setActionError('Turn off Lead access to use the all view-only role.');return}
  if(editing.id===currentPerson?.id&&!lead){setActionError('You cannot remove your own Lead access. Ask another Lead to change it.');return}
  if(editing.lead&&!lead&&!people.some(person=>person.id!==editing.id&&person.lead)){setActionError('At least one Lead role is required.');return}
  try{
   setBusy(true);setActionError('');
   await updatePersonRole(editing,{name:String(form.get('name')).trim(),position:String(form.get('position')).trim(),code:String(form.get('code')).trim().toUpperCase(),lead,accessRights:accessRightsFromForm(form,lead)});
   setEditing(null);
  }catch(err){setActionError(err instanceof Error?err.message:'Unable to update this role.')}finally{setBusy(false)}
 }

 async function removeRole(){
  if(!deleting||!canManage)return;
  if(deleting.id===currentPerson?.id){setActionError('You cannot delete your own role.');return}
  if(deleting.lead&&!people.some(person=>person.id!==deleting.id&&person.lead)){setActionError('At least one Lead role is required.');return}
  try{
   setBusy(true);setActionError('');
   await deletePersonRole(deleting);
   setDeleting(null);
  }catch(err){setActionError(err instanceof Error?err.message:'Unable to delete this role.')}finally{setBusy(false)}
 }
 async function changePassword(){
  if(!passwordTarget||newPassword.length<6||!firebaseApp)return;
  try{setBusy(true);setActionError('');await httpsCallable(getFunctions(firebaseApp),'setUserPassword')({targetUid:passwordTarget.authUid,password:newPassword});setPasswordTarget(null);setNewPassword('');}catch(err){setActionError(err instanceof Error?err.message:'Unable to change password.')}finally{setBusy(false)}
 }

 return <AppShell>
  <PageHeader title="People & Roles" subtitle="Manage institute members, access rights and short codes." action={canManage?<Link href="/people/new" className="btn-primary">+ Add Person</Link>:undefined}/>
  {!permissionLoading&&!canManage&&<div className="mb-4 flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-700"><Eye size={16}/>View-only mode: role changes are disabled.</div>}
  <div className="card overflow-hidden">
   <div className="flex gap-1 overflow-auto border-b p-3">{['All People','Roles','Short Codes'].map(item=><button key={item} onClick={()=>setTab(item)} className={`rounded-lg px-4 py-2 text-xs font-semibold ${tab===item?'bg-blue-50 text-primary':'text-slate-500'}`}>{item}</button>)}</div>
   <div className="p-4">
    <div className="relative mb-4 max-w-md"><Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16}/><input className="input !pl-9" value={q} onChange={event=>setQ(event.target.value)} placeholder="Search people..."/></div>
    {error?<p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>:loading?<p className="py-10 text-center text-sm text-slate-400">Loading people...</p>:filtered.length?<>
     <div className="hidden grid-cols-[1.5fr_1fr_80px_60px_80px] gap-3 border-b px-3 py-2 text-[10px] font-bold uppercase text-slate-400 md:grid"><span>Name</span><span>Position</span><span>Code</span><span>Lead</span><span>{canManage?'Actions':''}</span></div>
     {filtered.map(person=><div key={person.id} className="grid grid-cols-[1fr_auto] items-center gap-3 border-b px-3 py-3 md:grid-cols-[1.5fr_1fr_80px_60px_80px]">
      <div className="flex items-center gap-2"><Avatar name={person.name} small/><div><p className="text-sm font-semibold">{person.name}</p><p className="text-xs text-slate-500 md:hidden">{person.position} • {person.code}</p></div></div>
      <span className="hidden text-xs md:block">{person.position}</span><span className="hidden text-xs font-bold md:block">{person.code}</span><span className="hidden text-xs md:block">{person.lead?'Yes':'No'}</span>
      {canManage?<div className="flex justify-end gap-1"><button onClick={()=>{setActionError('');setEditing(person)}} aria-label={`Edit ${person.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-primary"><Pencil size={16}/></button><button onClick={()=>{setActionError('');setPasswordTarget(person)}} disabled={!person.authUid} aria-label={`Change password for ${person.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-amber-50 hover:text-amber-700 disabled:opacity-30"><KeyRound size={16}/></button><button onClick={()=>{setActionError('');setDeleting(person)}} disabled={person.id===currentPerson?.id} aria-label={`Delete ${person.name}`} title={person.id===currentPerson?.id?'You cannot delete your own role':'Delete role'} className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30"><Trash2 size={16}/></button></div>:<span/>}
     </div>)}
    </>:<Empty text="No people found."/>}
   </div>
  </div>

  {editing&&<div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4"><form onSubmit={saveRole} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
   <div className="flex items-start justify-between"><div><h2 className="text-lg font-bold">Edit role</h2><p className="mt-1 text-sm text-slate-500">Update member details and access level.</p></div><button type="button" onClick={()=>setEditing(null)}><X size={20}/></button></div>
   <div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="sm:col-span-2"><span className="label">Full Name</span><input name="name" required className="input" defaultValue={editing.name}/></label><label><span className="label">Position</span><input name="position" list="edit-position-options" required className="input" defaultValue={editing.position}/><datalist id="edit-position-options"><option value="Teacher"/><option value="Headteacher"/><option value="Assistant Headteacher"/><option value="Chairperson"/><option value="Honorary Secretary"/><option value="Joint Honorary Secretary"/><option value="Associate Joint Honorary Secretary"/><option value="Finance Member"/></datalist><span className="mt-1 block text-[11px] text-slate-400">Position is for identification only. Access is controlled below.</span></label><label><span className="label">Short Code</span><input name="code" required maxLength={4} className="input uppercase" defaultValue={editing.code}/></label><label className="flex items-center justify-between rounded-xl border p-4 sm:col-span-2"><span className="text-sm font-semibold">Lead</span><input name="lead" type="checkbox" defaultChecked={Boolean(editing.lead)} className="h-5 w-5"/></label><AccessRightsFields defaults={editing.accessRights}/></div>
   {actionError&&<p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{actionError}</p>}
   <div className="mt-5 flex justify-end gap-3"><button type="button" onClick={()=>setEditing(null)} className="btn-secondary">Cancel</button><button disabled={busy} className="btn-primary disabled:opacity-50">{busy?'Saving...':'Save Changes'}</button></div>
  </form></div>}

  {passwordTarget&&<div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4"><form onSubmit={event=>{event.preventDefault();void changePassword()}} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"><h2 className="text-lg font-bold">Change User Password</h2><p className="mt-1 text-sm text-slate-500">Set a new password for {passwordTarget.name}.</p><input className="input mt-5" type="password" minLength={6} required value={newPassword} onChange={event=>setNewPassword(event.target.value)} placeholder="New password"/><div className="mt-5 flex justify-end gap-3"><button type="button" onClick={()=>setPasswordTarget(null)} className="btn-secondary">Cancel</button><button disabled={busy} className="btn-primary disabled:opacity-50">{busy?'Saving...':'Set Password'}</button></div></form></div>}
  {deleting&&<div className="fixed inset-0 z-[80] grid place-items-center bg-slate-950/50 p-4"><div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
   <div className="flex items-start justify-between"><div><h2 className="text-lg font-bold">Delete role</h2><p className="mt-1 text-sm text-slate-500">Remove {deleting.name} from People & Roles?</p></div><button onClick={()=>setDeleting(null)}><X size={20}/></button></div>
   <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">Their role, profile, and event assignments will be removed. Their Firebase login account is not deleted.</p>
   {actionError&&<p className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{actionError}</p>}
   <div className="mt-5 flex justify-end gap-3"><button onClick={()=>setDeleting(null)} className="btn-secondary">Cancel</button><button onClick={removeRole} disabled={busy} className="btn bg-rose-600 text-white disabled:opacity-50">{busy?'Deleting...':'Delete Role'}</button></div>
  </div></div>}
 </AppShell>;
}
