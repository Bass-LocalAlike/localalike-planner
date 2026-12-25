'use client';
import {useState} from 'react';
import type {Command} from '@/lib/workforce/service';
import {validateBrief} from '@/lib/workforce/brief';
export default function ProgressSummaryEditor({disabled,onSave,open}:{open?:boolean;disabled:boolean;onSave:(extra:Partial<Command>)=>Promise<boolean>}){
 const [result,setResult]=useState(''),[blocker,setBlocker]=useState(''),[next,setNext]=useState(''),[proof,setProof]=useState(''),[error,setError]=useState('');
 return <details className="ai-task-disclosure" open={open||undefined}><summary className="site-native-chevron">Update visible progress</summary><form onSubmit={async e=>{e.preventDefault();try{const quickReview=validateBrief({request:'Latest saved progress',done:result,blocked:blocker,decision:'No decision needed.',kind:'document',priority:'normal'});if(!next.trim())throw Error('Name the next action and owner.');if(await onSave({quickReview,nextAction:next,text:`Result: ${result}\nBlocker: ${blocker}\nNext: ${next}${proof?'\nProof: '+proof:''}`,url:proof})){setError('');setResult('');setBlocker('');setNext('');setProof('');}}catch(e){setError(e instanceof Error?e.message:'Could not save progress.');}}}>
 <label>Latest result<textarea value={result} onChange={e=>setResult(e.target.value)} maxLength={800}/></label>
 <label>Current blocker (or None)<textarea value={blocker} onChange={e=>setBlocker(e.target.value)} maxLength={800}/></label>
 <label>Next action and owner<textarea value={next} onChange={e=>setNext(e.target.value)} maxLength={500}/></label>
 <label>Proof link (HTTPS)<input type="url" value={proof} onChange={e=>setProof(e.target.value)} maxLength={2000}/></label>
 <small>Keep the result and blocker brief. This updates the overview without changing approvals, deadlines or task status.</small>
 {error&&<p role="alert">{error}</p>}<button disabled={disabled||!result.trim()||!blocker.trim()||!next.trim()}>Save visible progress</button>
 </form></details>;
}
