export const PROFILES = [
 {id:'social',name:'Social Media Manager',responsibility:'Prepare channel plans, captions and publishing packages.',deliverables:'Finished copy, channel notes and asset links. Publishing requires separate approval.'},
 {id:'research',name:'Researcher',responsibility:'Research audiences, competitors and campaign opportunities.',deliverables:'A sourced report with findings, dates and evidence links.'},
 {id:'video',name:'Video Editor',responsibility:'Turn supplied footage into reviewable edits.',deliverables:'An actual playable video file. A script or edit plan is not a finished video.'},
] as const;
export type ProfileId=(typeof PROFILES)[number]['id'];
export type State='queued'|'working'|'blocked'|'review'|'revision'|'approved';
export type Event={at:string;actor:string;action:string;text:string;requestId?:string;requestHash?:string};
export type Assignment={version:1;profile:ProfileId;state:State;events:Event[];deliverable?:{text:string;url:string;at:string;actor:string};};
const PREFIX='[AI-WORKFORCE:v1]\n';
export function decode(raw:string):Assignment|null {
 if(!raw.startsWith(PREFIX))return null;
 try{const data=JSON.parse(raw.slice(PREFIX.length)) as Assignment;
 if(data.version!==1||!PROFILES.some(p=>p.id===data.profile)||!['queued','working','blocked','review','revision','approved'].includes(data.state)||!Array.isArray(data.events)||!data.events.every(e=>typeof e.at==='string'&&typeof e.actor==='string'&&typeof e.action==='string'&&typeof e.text==='string'))return null;
 if(data.deliverable){if(typeof data.deliverable.text!=='string'||typeof data.deliverable.actor!=='string'||typeof data.deliverable.at!=='string')return null;data.deliverable.url=safeUrl(data.deliverable.url);}
 return data;
 }catch{return null;}
}
export function encode(data:Assignment){const raw=PREFIX+JSON.stringify(data);if(raw.length>28000)throw Error('Task history is full. Keep this record and create a follow-up assignment.');return raw;}
export function text(value:unknown,max=6000){if(typeof value!=='string'||!value.trim()||value.length>max)throw Error('Enter text within the allowed length.');return value.trim();}
export function safeUrl(value:unknown){if(!value)return '';const url=new URL(text(value,2000));if(url.protocol!=='https:')throw Error('Deliverable links must use HTTPS.');return url.href;}
export function advance(current:Assignment,action:string,input:{text?:unknown;url?:unknown},actor:string,at:string):Assignment{
 const next:Assignment={...current,events:[...current.events]};let note='';
 if(action==='message'){note=text(input.text,3000);}
 else if(action==='start'){if(!['queued','revision','blocked'].includes(current.state))throw Error('This assignment cannot start from its current state.');next.state='working';note=text(input.text,3000);}
 else if(action==='block'){if(current.state==='approved')throw Error('Approved work cannot be blocked.');next.state='blocked';note=text(input.text,3000);}
 else if(action==='submit'){if(!['working','revision'].includes(current.state))throw Error('Record work started before returning a deliverable.');note=text(input.text,10000);const url=safeUrl(input.url);if(current.profile==='video'&&!url)throw Error('Video work needs a playable deliverable link.');next.deliverable={text:note,url,actor,at};next.state='review';}
 else if(action==='approve'||action==='revise'){if(current.state!=='review'||!current.deliverable)throw Error('A returned deliverable is required before review.');note=text(input.text,3000);next.state=action==='approve'?'approved':'revision';}
 else throw Error('Unsupported action.');
 next.events.push({at,actor,action,text:note});return next;
}
export const STATE_LABELS:Record<State,string>={queued:'Queued · awaiting pickup',working:'Work started · recorded by member',blocked:'Blocked',review:'Deliverable awaiting approval',revision:'Revision requested',approved:'Approved'};
