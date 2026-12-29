import Image from 'next/image';

export function Brand({light=false,center=false}:{light?:boolean;center?:boolean}){
 return <div className={`flex items-center gap-3 ${center?'flex-col text-center':''}`}>
  <Image src="/alhaq-logo.png" alt="Al-Haq REC logo" width={96} height={80} className={`${center?'h-20 w-24':'h-12 w-14'} shrink-0 object-contain`} priority={center} unoptimized />
  <div>
   <div className={`font-bold tracking-tight ${light?'text-white':'text-slate-950'}`}>AL-HAQ REC</div>
   <div className={`text-[10px] ${light?'text-blue-200':'text-slate-500'}`}>REC Management System</div>
  </div>
 </div>
}
