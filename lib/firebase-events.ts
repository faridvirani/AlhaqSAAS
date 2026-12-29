import {get,push,ref,set,update} from 'firebase/database';
import {auth,realtimeDb} from './firebase';

export type EventWrite={title:string;date:string;start:string;end:string;location:string;expected:number;description:string;people:string[];services:string[];portfolioSections:string[];creatorName:string;creatorPosition:string;album?:string};

export async function saveEvent(data:EventWrite,id?:string){
 if(!realtimeDb) throw new Error('Firebase is not configured. Add the Firebase web app values to .env.local.');
 const now=Date.now();
 const user=auth?.currentUser;
 const {creatorName:enteredName,creatorPosition:enteredPosition,...eventData}=data;
 let creatorName=enteredName.trim()||user?.displayName||'',creatorPosition=enteredPosition.trim();
 if(!creatorName&&user){const profileSnapshot=await get(ref(realtimeDb,`userProfiles/${user.uid}`));const personId=(profileSnapshot.val() as {personId?:string}|null)?.personId;if(personId){const personSnapshot=await get(ref(realtimeDb,`people/${personId}`));const profile=personSnapshot.val() as {name?:string;position?:string}|null;creatorName=profile?.name||creatorName;creatorPosition=profile?.position||creatorPosition}}
 const payload={...eventData,updatedAt:now,createdByName:creatorName,createdByPosition:creatorPosition,...(id?{}:{createdAt:now,createdBy:user?.email||user?.uid||'',createdByUid:user?.uid||'',status:'Upcoming'})};
 const publicProjection={title:payload.title,date:payload.date,start:payload.start,end:payload.end,location:payload.location,createdByName:payload.createdByName,createdByPosition:payload.createdByPosition};
 if(id){await update(ref(realtimeDb),{[`events/${id}`]:payload,[`publicEvents/${id}`]:publicProjection});return id}
 const created=push(ref(realtimeDb,'events'));
 await update(ref(realtimeDb),{[`events/${created.key}`]:payload,[`publicEvents/${created.key}`]:publicProjection});
 if(!created.key) throw new Error('Firebase did not return an event ID.');
 return created.key;
}
