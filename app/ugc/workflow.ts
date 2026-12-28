import type {UGCRow} from '@/lib/ugc/server';
export const workflowLabels=['Request','Review & deliverables','Creator reporting','Verify','Complete'];
export function workflowStage(record:UGCRow,items:UGCRow[]){
 if(!record['Confirmed Date'])return 1;
 if(items.length&&items.every(item=>item['Verification Status']==='Verified'))return 4;
 if(items.some(item=>item['Verification Status']==='Pending Review'))return 3;
 return 2;
}
export function friendlyError(message:string){
 if(message.includes('UGC_REPORT_BASE_URL'))return 'The creator reporting address is not configured. Ask the owner to check the creator reporting address. Your draft is kept; confirmation has not completed.';
 if(message.includes('An Admin must evaluate'))return 'Evaluate this full sponsorship before approving its terms. Your deliverables can still be saved as a draft.';
 if(message.includes('pending or needs review'))return 'An earlier attempt is awaiting inspection in Activity Log. Your draft is kept. Ask the owner to check the original error before trying confirmation again.';
 return message;
}
