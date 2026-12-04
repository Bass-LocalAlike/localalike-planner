async function sourceCall(body:Record<string,unknown>,_attempts=2){
 if(process.env.MARKETING_STORAGE_PROVIDER!=='supabase')throw new Error('The Local Alike database connection is not configured.');
 const {callMarketingDatabase}=await import('../marketing/database');return callMarketingDatabase(body);
}

export async function callStudio(body:Record<string,unknown>,attempts=2){
 const {journalAvailable,overlayJournals,writeJournal}=await import('../workforce/journal-store');
 if(body.workforceRevision){if(!journalAvailable())throw Error('Conversation database unavailable. Retry the original save.');return writeJournal(body);}
 const result=await sourceCall(body,attempts);
 return body.action==='v4.studio'&&journalAvailable()?overlayJournals(result as unknown as import('./model').Dataset):result;
}
