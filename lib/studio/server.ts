import {sourceVisibility,visibleSourceResult} from '@/lib/projects/visibility';
async function sourceCall(body:Record<string,unknown>,_attempts=2,policy?:Awaited<ReturnType<typeof sourceVisibility>>){
 if(process.env.MARKETING_STORAGE_PROVIDER!=='supabase')throw new Error('The Local Alike database connection is not configured.');
 const {callMarketingDatabase}=await import('../marketing/database');return callMarketingDatabase(body,policy);
}

export async function callStudio(body:Record<string,unknown>,attempts=2,viewerEmail?:string,editorProject?:string){
 const {journalAvailable,overlayJournals,writeJournal}=await import('../workforce/journal-store');
 if(body.workforceRevision){if(!journalAvailable())throw Error('Conversation database unavailable. Retry the original save.');return writeJournal(body);}
 const policy=await sourceVisibility(body,viewerEmail);
 if(editorProject&&policy){
  const email=String(body.actorEmail||body.currentUserEmail||'');
  const {directProjects,ownedProjects}=await import('@/lib/access');
  if(!email||![...await directProjects(email),...await ownedProjects(email)].includes(editorProject))throw Error('Editor grant unavailable');
  policy.scope=[editorProject];
  policy.restricted=policy.restricted?.filter(id=>id!==editorProject);
 }
 const result=visibleSourceResult(await sourceCall(body,attempts,policy),body,policy);
 return body.action==='v4.studio'&&journalAvailable()?overlayJournals(result as unknown as import('./model').Dataset):result;
}
