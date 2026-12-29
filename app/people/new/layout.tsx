import {WriteGuard} from '@/components/write-guard';

export default function NewPersonLayout({children}:{children:React.ReactNode}){
 return <WriteGuard backHref="/people">{children}</WriteGuard>;
}
