import {redirect} from 'next/navigation';
export default async function CentralObras({searchParams}:{searchParams:Promise<{obra?:string}>}){const {obra}=await searchParams;redirect(obra?`/dashboard/obras/${encodeURIComponent(obra)}`:'/dashboard/obras');}
