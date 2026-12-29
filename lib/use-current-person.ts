'use client';

import {useEffect,useState} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import {auth} from './firebase';
import {Person} from './data';
import {subscribeCurrentPerson} from './realtime-data';

export function canWrite(person:Person|null){
 return Boolean(person&&!person.accessRights?.allReadOnly);
}

export function hasAcademicAccess(person:Person|null){return Boolean(person&&(person.lead||person.accessRights?.allReadOnly||person.accessRights?.academic===true))}
export function hasAcademicWriteAccess(person:Person|null){return Boolean(person&&(person.lead||(!person.accessRights?.allReadOnly&&person.accessRights?.academic===true)))}
export function hasEventAccess(person:Person|null){return Boolean(person&&(person.lead||person.accessRights?.allReadOnly||person.accessRights?.events===true))}
export function hasEventWriteAccess(person:Person|null){return Boolean(person&&(person.lead||(!person.accessRights?.allReadOnly&&person.accessRights?.events===true)))}
export function hasPortfolioAccess(person:Person|null,section:string){const permission=person?.accessRights?.portfolioPermissions?.[section];return Boolean(person&&(person.lead||person.accessRights?.allReadOnly||person.accessRights?.portfolios?.[section]===true||permission==='read'||permission==='write'))}
export function hasPortfolioWriteAccess(person:Person|null,section:string){const permission=person?.accessRights?.portfolioPermissions?.[section];return Boolean(person&&(person.lead||(!person.accessRights?.allReadOnly&&(permission==='write'||(permission===undefined&&person.accessRights?.portfolios?.[section]===true)))))}
export function hasAdmissionApprovalAccess(person:Person|null){const position=person?.position.trim().toLowerCase().replace(/[\s-]+/g,'');return Boolean(person&&(person.lead||(!person.accessRights?.allReadOnly&&person.accessRights?.approveAdmissions&&(position==='headteacher'||position==='assistantheadteacher'||position==='asstheadteacher'))))}
export function canEditCurriculum(person:Person|null){return Boolean(!person?.accessRights?.allReadOnly&&hasAcademicAccess(person))}
export function canDeleteCurriculum(person:Person|null){return Boolean(person?.lead)}
export function canAccessPath(person:Person|null,path:string){
 const normalized=path.replace(/\/+$/,'')||'/';
 if(person?.accessRights?.allReadOnly){
  if(normalized==='/events/new'||normalized==='/events/edit'||normalized.startsWith('/people')||normalized.startsWith('/settings'))return false;
  return true;
 }
 if(normalized==='/curriculum'||normalized.startsWith('/curriculum/')||normalized==='/observations'||normalized.startsWith('/observations/'))return hasAcademicAccess(person);
 if(normalized==='/teachers'||normalized.startsWith('/teachers/'))return hasAcademicAccess(person);
 if(normalized==='/timetable'||normalized.startsWith('/timetable/'))return hasAcademicAccess(person);
 if(normalized==='/calendar'||normalized.startsWith('/calendar/'))return Boolean(person);
 if(normalized.startsWith('/portfolio/'))return hasPortfolioAccess(person,normalized.split('/')[2]||'');
 if(normalized==='/events'||normalized.startsWith('/events/')||normalized==='/my-events'||normalized==='/reports'||normalized.startsWith('/reports/'))return hasEventAccess(person);
 if(normalized==='/people'||normalized.startsWith('/people/')||normalized==='/settings'||normalized.startsWith('/settings/'))return Boolean(person?.lead);
 return true;
}

export function useCurrentPerson(){
 const [person,setPerson]=useState<Person|null>(null),[loading,setLoading]=useState(Boolean(auth));
 useEffect(()=>{
  let stopPerson=()=>{};
  if(!auth)return;
  const stopAuth=onAuthStateChanged(auth,user=>{
   stopPerson();
   if(!user){setPerson(null);setLoading(false);return}
   stopPerson=subscribeCurrentPerson(user.uid,item=>{
    setPerson(item);
    setLoading(false);
   },()=>{setPerson(null);setLoading(false)});
  });
  return()=>{stopAuth();stopPerson()};
 },[]);
 return {person,loading,canWrite:canWrite(person),canEditCurriculum:canEditCurriculum(person),canDeleteCurriculum:canDeleteCurriculum(person),hasAcademicAccess:hasAcademicAccess(person),hasEventAccess:hasEventAccess(person)};
}
