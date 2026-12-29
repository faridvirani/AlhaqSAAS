import type {Metadata} from 'next';
import Link from 'next/link';
import {ShieldCheck} from 'lucide-react';

export const metadata:Metadata={
 title:'Privacy Policy | Al-Haq REC',
 description:'Privacy policy for the Al-Haq REC management system.',
};

const sections=[
 {
  title:'Information we collect',
  body:'Al-Haq REC stores the registration, contact, attendance, admission, and human-resources information entered by authorized REC staff. This may include profile photographs and supporting documents.',
 },
 {
  title:'How information is used',
  body:'Information is used only to administer REC programs, manage registrations and admissions, maintain internal records, and support authorized operational activities.',
 },
 {
  title:'Photo storage',
  body:'When an authorized user chooses to upload or capture a photograph, the application stores the compressed image in Firebase Storage and links it to the relevant REC record. Staff do not need to connect a separate personal storage account.',
 },
 {
  title:'Sharing and security',
  body:'Access to the management system and photo uploads is limited to authenticated users. Generated file links are stored with the relevant record so authorized staff can display the photo. We do not sell personal information or use it for advertising.',
 },
 {
  title:'Retention and deletion',
  body:'Records are retained while needed for REC administration. Authorized administrators may update or remove records and uploaded files. You may contact us to request correction or deletion of information.',
 },
];

export default function PrivacyPage(){
 return <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-800 sm:px-6">
  <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
   <header className="border-b border-slate-200 bg-gradient-to-br from-blue-50 to-white px-6 py-8 sm:px-10">
    <div className="mb-4 grid h-12 w-12 place-items-center rounded-xl bg-blue-600 text-white"><ShieldCheck size={25}/></div>
    <p className="text-sm font-semibold text-blue-700">Al-Haq REC</p>
    <h1 className="mt-1 text-3xl font-bold text-slate-950">Privacy Policy</h1>
    <p className="mt-3 text-sm text-slate-500">Last updated: 14 September 2026</p>
   </header>

   <div className="space-y-7 px-6 py-8 sm:px-10">
    <p className="leading-7 text-slate-600">This policy explains how the Al-Haq REC management system handles information provided by authorized users.</p>
    {sections.map(section=><section key={section.title}>
     <h2 className="text-lg font-bold text-slate-900">{section.title}</h2>
     <p className="mt-2 leading-7 text-slate-600">{section.body}</p>
    </section>)}
    <section>
     <h2 className="text-lg font-bold text-slate-900">Contact</h2>
     <p className="mt-2 leading-7 text-slate-600">For privacy questions or requests, email <a className="font-semibold text-blue-700 underline" href="mailto:rec.alhaq@gmail.com">rec.alhaq@gmail.com</a>.</p>
    </section>
   </div>

   <footer className="flex items-center justify-between gap-4 border-t border-slate-200 bg-slate-50 px-6 py-5 text-sm sm:px-10">
    <span className="text-slate-500">Al-Haq REC Management System</span>
    <Link className="font-semibold text-blue-700 hover:underline" href="/">Return home</Link>
   </footer>
  </div>
 </main>;
}
