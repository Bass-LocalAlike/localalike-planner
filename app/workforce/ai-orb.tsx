
'use client';
import AgentCharacter from './agent-character';
/** The company AI destination uses Ari's shared presentation identity. */
export default function AIOrb({size=30,busy=false,className=''}:{size?:number;busy?:boolean;className?:string}){return <AgentCharacter size={size} state={busy?'working':'idle'} className={className}/>;}
