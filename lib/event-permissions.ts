import {EventItem,Person} from './data';
import {hasEventWriteAccess} from './use-current-person';

export function canEditEvent(person:Person|null,event:EventItem){
 return Boolean(event)&&hasEventWriteAccess(person);
}

export function canFollowUpEvent(person:Person|null,event:EventItem){
 return hasEventWriteAccess(person)&&event.status==='Completed';
}
