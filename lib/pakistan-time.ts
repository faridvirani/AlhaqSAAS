import {EventItem} from './data';
const zone='Asia/Karachi';
function parts(date=new Date()){const values=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));return values}
export function pakistanToday(){const p=parts();return `${p.year}-${p.month}-${p.day}`}
export function pakistanTime(){const p=parts();return `${p.hour}:${p.minute}`}
export function deriveEventStatus(event:Pick<EventItem,'date'|'start'|'end'>){const today=pakistanToday(),now=pakistanTime();if(!event.date)return 'Upcoming';if(event.date<today)return 'Completed';if(event.date>today)return 'Upcoming';if(event.end&&now>=event.end)return 'Completed';if(event.start&&now<event.start)return 'Upcoming';return 'Ongoing'}
