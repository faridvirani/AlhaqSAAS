import './globals.css';import type {Metadata} from 'next';
export const metadata:Metadata={title:'Al-Haq REC',description:'REC Management System',icons:{icon:'/alhaq-logo.png',apple:'/alhaq-logo.png'}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
