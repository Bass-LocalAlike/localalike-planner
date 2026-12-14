import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import QuestionCards from '../app/workforce/question-cards';
import type {Assignment} from '../lib/workforce/model';
const task={id:'T900',title:'Synthetic response review',raw:'journal:1:fixture',assignment:{version:1,profile:'coordinator',state:'working',events:[{action:'ask',at:'2026-12-11T03:00:00Z',actor:'owner@example.test',requestId:'synthetic-question',text:'Confirm the next step'}]} as Assignment};
function App(){const [retries,setRetries]=useState(0);useEffect(()=>{const retry=()=>{setRetries(n=>n+1);window.dispatchEvent(new CustomEvent('la-workforce-confirmed',{detail:{action:'message',id:task.id,questionRef:'synthetic-question',text:'Keep this draft'}}));};window.addEventListener('la-workforce-retry-save',retry);return()=>window.removeEventListener('la-workforce-retry-save',retry);},[]);return <><output aria-label="Retries">{retries}</output><QuestionCards tasks={[task]} canEdit canControl locked={false} actorEmail="owner@example.test" onSave={async(_action,extra)=>{window.dispatchEvent(new CustomEvent('la-workforce-save-error',{detail:{...extra,message:'Connection interrupted. Retry the original request.',retryable:true}}));return false;}}/></>}
createRoot(document.getElementById('root')!).render(<App/>);
