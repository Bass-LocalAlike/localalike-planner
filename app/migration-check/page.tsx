import {notFound} from 'next/navigation';
import {getChatGPTUser} from '@/app/chatgpt-auth';
import {OWNER_EMAIL} from '@/lib/access';
import DemoCheck from './demo-check';

export const dynamic='force-dynamic';
export default async function MigrationCheck(){
 if(process.env.PLANNER_RUNTIME!=='vercel'||process.env.MIGRATION_TOOLS_ENABLED!=='true')notFound();
 const user=await getChatGPTUser();
 if(user?.email?.toLowerCase()!==OWNER_EMAIL)notFound();
 return <main style={{padding:32,maxWidth:840,margin:'auto'}}><h1>Migration checks</h1><p>Owner-only checks for the approved demo itinerary. Saves use the normal connector. Uploaded test files remain private.</p><DemoCheck/></main>;
}
