/** Office presence describes people with a recently visible office tab, never work execution. */
export const PRESENCE_TTL=45000;
export const OFFICE_ENTRY={x:-13,z:15};
export type OfficePerson={id:string;name:string;color:string;x:number;z:number;joinedAt:number;seenAt:number;self?:boolean};
export const HUMAN_COLORS=['#b1a0df','#87b9ac','#d5a17d','#89accb','#c59cb9','#b9b179'];
export function presencePosition(value:unknown){const p=value as {x?:unknown;z?:unknown}|null;if(!p||typeof p.x!=='number'||typeof p.z!=='number'||!Number.isFinite(p.x)||!Number.isFinite(p.z)||p.x< -32||p.x>32||p.z< -26||p.z>34)throw Error('Choose a position inside the office.');return {x:Math.round(p.x*20)/20,z:Math.round(p.z*20)/20};}
export function sessionId(value:unknown){if(typeof value!=='string'||!/^[-a-zA-Z0-9]{16,64}$/.test(value))throw Error('Refresh your office session.');return value;}
