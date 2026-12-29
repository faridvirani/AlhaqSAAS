import {WriteGuard} from '@/components/write-guard';

export default function FollowUpLayout({children}:{children:React.ReactNode}){
 return <WriteGuard backHref="/events">{children}</WriteGuard>;
}
