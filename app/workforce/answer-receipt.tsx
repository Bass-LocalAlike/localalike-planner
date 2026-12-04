import {answerNext,replyDateLabel} from '@/lib/workforce/questions';
import type {Assignment} from '@/lib/workforce/model';
import {AGENT_IDENTITIES} from './agent-identity';
import ReviewDocument from './review-document';
export default function AnswerReceipt({assignment,questionRef,receipt}:{assignment:Assignment;questionRef:string;receipt?:ReturnType<typeof answerNext>}){
 const result=receipt||answerNext(assignment,questionRef);if(!result)return null;const name=AGENT_IDENTITIES[result.owner].name;
 return <section className="ai-answer-receipt" role="status"><strong>Answer received</strong><p><b>Responsible agent:</b> {name}</p><p><b>Status:</b> {result.stage==='handed_off'?'Decision delivered to the linked task':result.stage==='picked_up'?'Pickup recorded':'Waiting for '+name+' to pick up'}</p><p><b>Next action:</b> {result.nextAction}</p>{result.stage==='handed_off'&&<p><b>Next update:</b> when the recipient records progress or returns a result.</p>}<details><summary className="site-native-chevron">Your saved answer</summary><ReviewDocument text={result.answer.text}/><small>{replyDateLabel(result.answer.at)}</small></details><small>This saves your decision. Publication, spending and external actions keep their existing approvals.</small></section>;
}
