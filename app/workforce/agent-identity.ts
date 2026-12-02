import type {ProfileId,Assignment} from '@/lib/workforce/model';
export type AgentActivityState='idle'|'hovered'|'listening'|'thinking'|'working'|'speaking'|'completed'|'approval'|'error'|'sleeping';
export const AGENT_IDENTITIES={
 coordinator:{name:'Ari',role:'Team Coordinator',color:'#a98aff',light:'#e7dcff',accessory:'cap',period:'4s'},
 social:{name:'Milo',role:'Social Media',color:'#f4a171',light:'#ffe1c1',accessory:'beanie',period:'3.4s'},
 quality:{name:'Clara',role:'Quality & Consistency',color:'#74cfac',light:'#daffe9',accessory:'glasses',period:'4.4s'},
 research:{name:'Atlas',role:'Research & Strategy',color:'#6e9eff',light:'#d7e9ff',accessory:'explorer',period:'4.6s'},
 ads:{name:'Max',role:'Ads & Performance',color:'#cf84ee',light:'#ffe0ff',accessory:'visor',period:'3.6s'},
 join_tour:{name:'Luna',role:'Join-tour',color:'#e79acb',light:'#ffe2f3',accessory:'hiking',period:'4.2s'},
 marketing_project:{name:'Nova',role:'Marketing Projects',color:'#e6ba64',light:'#fff0c9',accessory:'laptop',period:'4s'},
 fund_outreach:{name:'Theo',role:'Fund Outreach',color:'#83b8ed',light:'#dfefff',accessory:'collar',period:'4.3s'},
 proposal_fund:{name:'Sage',role:'Proposals & Funds',color:'#76b998',light:'#dfffdf',accessory:'books',period:'4.8s'},
 video:{name:'Video archive',role:'Retained history',color:'#9ca4b8',light:'#e4e8f0',accessory:'none',period:'4s'},
} as const satisfies Record<ProfileId,{name:string;role:string;color:string;light:string;accessory:string;period:string}>;
/** Saved 'working' is a historical record, not proof of a live process. */
export function agentActivity(enabled:boolean|undefined,tasks:Array<{assignment:Assignment}>,saving=false):AgentActivityState{
 if(saving)return 'working';if(enabled===false)return 'sleeping';if(tasks.some(t=>t.assignment.state==='review'))return 'approval';return 'idle';
}
